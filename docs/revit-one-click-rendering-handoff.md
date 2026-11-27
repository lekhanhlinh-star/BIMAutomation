# Hợp Đồng Kỹ Thuật & Tài Liệu Bàn Giao: Revit Add-In One-Click AI Rendering

Tài liệu này là hợp đồng giao tiếp kỹ thuật (API & Data Contract) chuẩn mực dành cho AI/kỹ sư triển khai Revit Add-in (.NET Framework 4.8 / .NET 8 C#). Add-in sẽ chịu trách nhiệm thu thập dữ liệu từ Revit View 3D hiện hành, đóng gói thành **Scene Input Bundle**, gửi tới Backend Gateway, thăm dò tiến độ và hiển thị kết quả render chân thực bảo toàn hình học kiến trúc.

```text
BASE_URL = https://app.bimautomation.solutions  (hoặc http://localhost:8088 khi chạy local/dev)
AI Microservice = http://localhost:8010
```

---

## 1. Kiến Trúc Tổng Quan Trải Nghiệm "One-Click Render"

```
+---------------------------------------------------------------------------------------+
|                                    REVIT ADD-IN                                       |
|                                                                                       |
|  1. Người dùng mở View 3D -> Bấm nút "AI Render" (One-Click)                           |
|  2. Tự động kiểm tra View 3D hợp lệ & Lấy Google OAuth JWT Token                     |
|  3. Xuất cặp ảnh đồng bộ kích thước (1280x720 hoặc 1920x1080):                        |
|     - Primary RGB (Shaded / Realistic)                                               |
|     - Edge Pass (Hidden Line wireframe giữ cạnh hình học)                            |
|  4. Trích xuất Camera (Eye, Target, Up, FOV, AspectRatio)                             |
|  5. Thu thập danh mục vật liệu BIM & Category visible trong View 3D                  |
|  6. Đóng gói SceneBundleRequest (JSON) -> POST /api/v1/rendering/bundles/submit       |
+------------------------------------------+--------------------------------------------+
                                           |
                                           v
+---------------------------------------------------------------------------------------+
|                                  BACKEND GATEWAY                                      |
|                                                                                       |
|  7. Xác thực User (Google OAuth PKCE Bearer Token)                                    |
|  8. Kiểm tra Idempotency theo (user_id, client_request_id):                          |
|     - Trùng lặp payload -> Trả về RenderJob hiện tại (200 OK)                          |
|     - Trùng client_request_id nhưng đổi tham số -> Báo lỗi 409 Conflict               |
|  9. Lưu Bundle nặng xuống disk storage (`/data/rendering_storage/{job_id}_bundle.json)|
| 10. Tạo bản ghi RenderJob (Durable State Machine):                                    |
|     `QUEUED` -> Tạm giữ Credit (`credit_status=RESERVED`)                             |
| 11. Đẩy job_id vào Celery Task Queue (Redis Broker)                                   |
| 12. Trả về RenderJobRead (201 Created) ngay lập tức cho Add-in                        |
+------------------------------------------+--------------------------------------------+
                                           |
                                           v
+---------------------------------------------------------------------------------------+
|                           CELERY WORKER & AI MICROSERVICE                             |
|                                                                                       |
| 13. Celery Worker nhận job_id -> Cập nhật trạng thái `PREPARING`                      |
| 14. Đọc bundle JSON từ disk storage -> Kiểm tra cờ hủy (`CANCEL_REQUESTED`)          |
| 15. Cập nhật `GENERATING` -> Gọi AI Microservice (POST /api/v1/render/bundle)         |
| 16. AI Microservice nạp Primary RGB + Edge Pass + Metadata vật liệu                   |
| 17. LLM / Diffusion Vision Model tạo ảnh Photorealistic bảo toàn cấu trúc             |
| 18. Worker cập nhật `VALIDATING` -> Lưu ảnh -> Chuyển `SUCCEEDED`                     |
| 19. Quyết toán Credit (`credit_status=SETTLED`)                                       |
+------------------------------------------+--------------------------------------------+
                                           |
                                           v
+---------------------------------------------------------------------------------------+
|                                    REVIT ADD-IN                                       |
|                                                                                       |
| 20. Add-in Polling `GET /api/v1/rendering/jobs/{job_id}` mỗi 2.5 giây                |
| 21. Cập nhật thanh tiến độ theo `stage` (queued -> preparing -> generating -> ...)     |
| 22. Khi `SUCCEEDED` -> Gọi `GET /api/v1/rendering/jobs/{job_id}/output`               |
| 23. Hiển thị ảnh render trên giao diện WPF -> Cho phép Lưu ảnh / Chèn vào Sheet Revit |
+------------------------------------------+--------------------------------------------+
```

---

## 2. Đặc Tả Chi Tiết REST API Cho Add-In

Tất cả các endpoint dưới đây yêu cầu Header xác thực:
```http
Authorization: Bearer <access_token_nhan_tu_oauth>
Content-Type: application/json
```

### 2.1. Tiếp nhận gói Scene Bundle: `POST /api/v1/rendering/bundles/submit`

- **Mục đích**: Gửi dữ liệu trích xuất từ Revit để bắt đầu tác vụ render.
- **Tính lũy thừa (Idempotency)**: Backend dùng bộ khóa `(user_id, client_request_id)`.
  - Nếu gửi lại cùng một `client_request_id` với nội dung giống hệt: Backend trả về `200 OK` cùng thông tin job đang chạy hoặc đã xong (không trừ thêm credit, không chạy lại vô ích).
  - Nếu gửi cùng `client_request_id` nhưng thay đổi thông số hoặc ảnh: Backend trả về `409 Conflict`.
- **Status Code**: `201 Created` (nếu tạo job mới) hoặc `200 OK` (nếu trùng lặp lũy thừa).

#### Request Body Schema (`SceneBundleRequest`)
```json
{
  "identification": {
    "schema_version": "1.0.0",
    "bundle_id": "bnd_20260912_143000_a1b2c3d4",
    "client_request_id": "revit_req_6f9c4021-992a-4a24-9df2-04d88e018612",
    "revit_version": "2024.2",
    "addin_version": "1.0.0",
    "document_id": "urn:adsk.wipprod:fs.file:vf.xyz123",
    "document_title": "BietThuNghiDuong_DaLat.rvt",
    "view_id": "128945",
    "view_unique_id": "6f9c4021-992a-4a24-9df2-04d88e018612-0001f7a9",
    "view_name": "{3D - Exterior Sunset}",
    "timestamp": "1726123800"
  },
  "camera": {
    "projection_type": "perspective",
    "eye": { "x": 15.24, "y": -22.18, "z": 8.50 },
    "target_or_direction": { "x": 0.0, "y": 0.0, "z": 1.50 },
    "up_vector": { "x": 0.0, "y": 0.0, "z": 1.0 },
    "fov_degrees": 54.0,
    "aspect_ratio": 1.7778,
    "width_px": 1280,
    "height_px": 720,
    "unit": "millimeters",
    "crop_box_active": true,
    "section_box_active": false
  },
  "images": [
    {
      "role": "primary_rgb",
      "mime_type": "image/png",
      "width_px": 1280,
      "height_px": 720,
      "data_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "description": "Revit 3D View Shaded Display"
    },
    {
      "role": "edge_pass",
      "mime_type": "image/png",
      "width_px": 1280,
      "height_px": 720,
      "data_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "description": "Revit 3D Hidden Line Wireframe"
    }
  ],
  "bim_context": {
    "materials": [
      {
        "material_id": "mat_48912",
        "name": "Concrete - Cast In Situ - Fairface",
        "category": "Walls",
        "color_rgb": [210, 210, 205],
        "transparency": 0.0,
        "roughness": 0.65,
        "is_surface_finish": true,
        "confidence": "high"
      },
      {
        "material_id": "mat_48915",
        "name": "Glass - Low-E Double Glazed Clear",
        "category": "Windows",
        "color_rgb": [220, 240, 245],
        "transparency": 0.85,
        "roughness": 0.05,
        "is_surface_finish": true,
        "confidence": "high"
      },
      {
        "material_id": "mat_48920",
        "name": "Wood - Teak Exterior Decking",
        "category": "Floors",
        "color_rgb": [160, 115, 75],
        "transparency": 0.0,
        "roughness": 0.45,
        "is_surface_finish": true,
        "confidence": "high"
      }
    ],
    "categories_present": ["Walls", "Floors", "Roofs", "Windows", "Doors", "Railings", "Topography"],
    "element_count_hint": 340,
    "level_count_hint": 3
  },
  "options": {
    "view_type": "auto",
    "geometry_mode": "strict",
    "quality": "preview_1k",
    "style_preset": null,
    "lighting_preset": null,
    "material_mood": null,
    "preservation_elements": [
      "lock_structure",
      "lock_roof",
      "lock_fenestration",
      "lock_camera",
      "lock_geometric_fidelity"
    ],
    "preservation_notes": null,
    "custom_prompt": null,
    "reference_render_id": null
  }
}
```

> **Nguyên tắc One-Click**:
> - Trường `options.view_type`: Mặc định đặt `"auto"` (AI tự nhận diện ngoại thất/nội thất dựa vào bối cảnh hình học).
> - Các trường `style_preset`, `lighting_preset`, `material_mood`, `custom_prompt`: Mặc định gửi `null`. AI sẽ tự động áp dụng ánh sáng trung tính tự nhiên và giữ đúng mood vật liệu BIM của công trình. Người dùng KHÔNG BỊ BẮT BUỘC phải chọn bất kỳ preset nào.

#### Response Schema (`RenderJobRead`) - 201 Created
```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "client_request_id": "revit_req_6f9c4021-992a-4a24-9df2-04d88e018612",
  "bundle_id": "bnd_20260912_143000_a1b2c3d4",
  "status": "QUEUED",
  "stage": "queued",
  "progress": 5,
  "view_type": "auto",
  "quality": "preview_1k",
  "credit_cost": 1,
  "credit_status": "RESERVED",
  "created_at": "2026-09-12T07:30:00.123456Z",
  "started_at": null,
  "completed_at": null,
  "result": null,
  "error": null,
  "warnings": []
}
```

---

### 2.2. Polling tiến độ: `GET /api/v1/rendering/jobs/{job_id}`

- **Mục đích**: Add-in gọi định kỳ để cập nhật thanh tiến độ (Progress Bar) và chờ kết quả.
- **Bảo mật**: Phân quyền nghiêm ngặt (Ownership Isolation). Nếu User B gọi `job_id` của User A, Backend sẽ trả về `403 Forbidden`.
- **Tần suất khuyến nghị**: 2.0s – 3.0s một lần (xem chi tiết tại Mục 5).

#### Response khi đang render (`status: GENERATING`):
```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "client_request_id": "revit_req_6f9c4021-992a-4a24-9df2-04d88e018612",
  "bundle_id": "bnd_20260912_143000_a1b2c3d4",
  "status": "GENERATING",
  "stage": "generating",
  "progress": 65,
  "view_type": "auto",
  "quality": "preview_1k",
  "credit_cost": 1,
  "credit_status": "RESERVED",
  "created_at": "2026-09-12T07:30:00.123456Z",
  "started_at": "2026-09-12T07:30:02.345678Z",
  "completed_at": null,
  "result": null,
  "error": null,
  "warnings": []
}
```

#### Response khi hoàn tất (`status: SUCCEEDED`):
```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "client_request_id": "revit_req_6f9c4021-992a-4a24-9df2-04d88e018612",
  "bundle_id": "bnd_20260912_143000_a1b2c3d4",
  "status": "SUCCEEDED",
  "stage": "completed",
  "progress": 100,
  "view_type": "auto",
  "quality": "preview_1k",
  "credit_cost": 1,
  "credit_status": "SETTLED",
  "created_at": "2026-09-12T07:30:00.123456Z",
  "started_at": "2026-09-12T07:30:02.345678Z",
  "completed_at": "2026-09-12T07:30:14.987654Z",
  "result": {
    "status": "success",
    "job_id": "ai_rnd_550e8400",
    "bundle_id": "bnd_20260912_143000_a1b2c3d4",
    "image_url": "/static/outputs/render_550e8400.png",
    "metadata": {
      "view_type": "exterior",
      "resolution": "1280x720",
      "generation_time_ms": 12640,
      "style_preset": "vietnam_modern_luxury_villa",
      "lighting_preset": "vietnam_midday_tropical"
    },
    "warnings": []
  },
  "error": null,
  "warnings": []
}
```

---

### 2.3. Hủy tác vụ an toàn: `POST /api/v1/rendering/jobs/{job_id}/cancel`

- **Mục đích**: Khi người dùng nhấn nút "Hủy" trên thanh tiến độ Add-in.
- **Hành vi**:
  - Nếu job đang ở trạng thái `QUEUED` hoặc `PREPARING`: Hủy ngay lập tức, chuyển sang `CANCELLED`, hoàn trả credit (`credit_status=REFUNDED`).
  - Nếu job đang ở `GENERATING`: Đánh dấu `CANCEL_REQUESTED`. Worker khi hoàn tất bước tính toán sẽ hủy việc ghi nhận kết quả và hoàn trả credit mà không làm gián đoạn worker Celery.
- **Response**: Trả về `RenderJobRead` với `status: CANCELLED` hoặc `CANCEL_REQUESTED`.

---

### 2.4. Tải ảnh kết quả: `GET /api/v1/rendering/jobs/{job_id}/output`

- **Mục đích**: Tải trực tiếp file ảnh render PNG chất lượng cao về Revit Add-in.
- **Response**: Binary Stream với Header `Content-Type: image/png`.
- **Lưu ý**: Chỉ tải được khi `status == SUCCEEDED`. Nếu chưa hoàn thành trả về `400 Bad Request`. Nếu không phải chủ sở hữu trả về `403 Forbidden`.

---

### 2.5. Bảng mã lỗi HTTP (Error Taxonomy)

| HTTP Code | Lý do | Hành động của Revit Add-in |
| :--- | :--- | :--- |
| `400 Bad Request` | Thiếu primary_rgb, sai tỉ lệ ảnh, hoặc tải output khi job chưa xong | Kiểm tra lại kích thước ảnh xuất từ Revit (width_px/height_px phải khớp) |
| `401 Unauthorized`| Token hết hạn hoặc không hợp lệ | Dùng Refresh Token lấy Access Token mới rồi thử lại |
| `403 Forbidden`   | Không có quyền truy cập job của tài khoản khác | Kiểm tra lại thông tin đăng nhập |
| `404 Not Found`   | `job_id` không tồn tại | Báo người dùng thực hiện render lại từ đầu |
| `409 Conflict`    | `client_request_id` bị tái sử dụng với thông số khác | Tạo `Guid.NewGuid()` mới cho mỗi lượt bấm render mới |
| `422 Unprocessable`| Dữ liệu JSON không đúng schema Pydantic | Kiểm tra lại kiểu dữ liệu của Camera, BIM Context |
| `500 Server Error`| Lỗi nội bộ gateway hoặc Celery broker | Hiển thị thông báo thử lại sau vài giây |
| `502 Bad Gateway` | AI microservice mất kết nối | Báo người dùng dịch vụ render đang bảo trì |

---

## 3. Hướng Dẫn C# Revit API: Trích Xuất Dữ Liệu View 3D

Phần này cung cấp mã nguồn C# chuẩn để tích hợp vào Revit Add-in.

### 3.1. Xuất Cặp Ảnh Đồng Kích Thước (Primary RGB + Edge Pass)

Để đảm bảo AI giữ đúng 100% hình khối kiến trúc, add-in xuất 2 ảnh có **cùng kích thước pixel chính xác**:
1. **Primary RGB**: Chế độ Shaded hoặc Realistic (thể hiện màu sắc, vật liệu).
2. **Edge Pass**: Chế độ Hidden Line (chỉ các đường nét hình học sắc cạnh).

```csharp
using System;
using System.IO;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;

public class RevitViewExporter
{
    public class ExportedImagesResult
    {
        public string PrimaryRgbBase64 { get; set; }
        public string EdgePassBase64 { get; set; }
        public int WidthPx { get; set; } = 1280;
        public int HeightPx { get; set; } = 720;
    }

    public static ExportedImagesResult ExportViewPair(Document doc, View3D view, int targetWidth = 1280)
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "BIMAutomation_Render");
        Directory.CreateDirectory(tempDir);

        string rgbPath = Path.Combine(tempDir, $"rgb_{Guid.NewGuid()}.png");
        string edgePath = Path.Combine(tempDir, $"edge_{Guid.NewGuid()}.png");

        var result = new ExportedImagesResult { WidthPx = targetWidth };

        // Lưu thiết lập hiển thị ban đầu để khôi phục sau khi xuất
        DisplayStyle originalDisplayStyle = view.DisplayStyle;

        using (Transaction t = new Transaction(doc, "Prepare AI Render Images"))
        {
            t.Start();

            // 1. Xuất ảnh Primary RGB (Shaded)
            view.DisplayStyle = DisplayStyle.Shading;
            doc.Regenerate();

            var optionsRgb = new ImageExportOptions
            {
                ExportRange = ExportRange.CurrentView,
                FilePath = rgbPath,
                HLRandWFViewsFileType = ImageFileType.PNG,
                ShadowViewsFileType = ImageFileType.PNG,
                ImageResolution = ImageResolution.DPI_72,
                PixelSize = targetWidth,
                ZoomType = ZoomFitType.FitToPage
            };
            doc.ExportImage(optionsRgb);

            // 2. Xuất ảnh Edge Pass (Hidden Line wireframe)
            view.DisplayStyle = DisplayStyle.HiddenLine;
            doc.Regenerate();

            var optionsEdge = new ImageExportOptions
            {
                ExportRange = ExportRange.CurrentView,
                FilePath = edgePath,
                HLRandWFViewsFileType = ImageFileType.PNG,
                ShadowViewsFileType = ImageFileType.PNG,
                ImageResolution = ImageResolution.DPI_72,
                PixelSize = targetWidth,
                ZoomType = ZoomFitType.FitToPage
            };
            doc.ExportImage(optionsEdge);

            // Khôi phục hiển thị ban đầu
            view.DisplayStyle = originalDisplayStyle;
            t.RollBack(); // Rollback để không làm bẩn Undo Stack của Revit
        }

        // Đọc byte và chuyển sang Base64
        byte[] rgbBytes = File.ReadAllBytes(rgbPath);
        byte[] edgeBytes = File.ReadAllBytes(edgePath);

        result.PrimaryRgbBase64 = Convert.ToBase64String(rgbBytes);
        result.EdgePassBase64 = Convert.ToBase64String(edgeBytes);

        // Dọn dẹp file tạm
        try { File.Delete(rgbPath); File.Delete(edgePath); } catch { }

        return result;
    }
}
```

---

### 3.2. Trích Xuất Thông Số Camera & Góc Nhìn (Camera Parameters)

```csharp
using System;
using Autodesk.Revit.DB;

public class RevitCameraExtractor
{
    public class CameraDto
    {
        public string projection_type { get; set; } = "perspective";
        public VectorDto eye { get; set; }
        public VectorDto target_or_direction { get; set; }
        public VectorDto up_vector { get; set; }
        public double fov_degrees { get; set; } = 54.0;
        public double aspect_ratio { get; set; } = 1.7778;
        public int width_px { get; set; } = 1280;
        public int height_px { get; set; } = 720;
        public string unit { get; set; } = "millimeters";
        public bool crop_box_active { get; set; }
        public bool section_box_active { get; set; }
    }

    public class VectorDto
    {
        public double x { get; set; }
        public double y { get; set; }
        public double z { get; set; }
    }

    public static CameraDto ExtractCamera(View3D view3d, int widthPx = 1280, int heightPx = 720)
    {
        var camera = new CameraDto
        {
            width_px = widthPx,
            height_px = heightPx,
            aspect_ratio = (double)widthPx / heightPx,
            projection_type = view3d.IsPerspective ? "perspective" : "orthographic",
            crop_box_active = view3d.CropBoxActive,
            section_box_active = view3d.IsSectionBoxActive
        };

        ViewOrientation3D orientation = view3d.GetOrientation();
        XYZ eye = orientation.EyePosition;
        XYZ forward = orientation.ForwardDirection;
        XYZ up = orientation.UpDirection;

        // Đổi từ feet (Revit internal unit) sang millimeters (1 ft = 304.8 mm)
        const double ftToMm = 304.8;

        camera.eye = new VectorDto { x = Math.Round(eye.X * ftToMm, 2), y = Math.Round(eye.Y * ftToMm, 2), z = Math.Round(eye.Z * ftToMm, 2) };
        camera.target_or_direction = new VectorDto { x = Math.Round(forward.X, 4), y = Math.Round(forward.Y, 4), z = Math.Round(forward.Z, 4) };
        camera.up_vector = new VectorDto { x = Math.Round(up.X, 4), y = Math.Round(up.Y, 4), z = Math.Round(up.Z, 4) };

        // Ước tính FOV mặc định của Revit 3D Perspective (khoảng 50-60 độ)
        camera.fov_degrees = 54.0;

        return camera;
    }
}
```

---

### 3.3. Trích Xuất Bảng Vật Liệu BIM (Visible Materials in View)

Chỉ thu thập các vật liệu thực tế xuất hiện trong View 3D hiện hành:

```csharp
using System;
using System.Collections.Generic;
using Autodesk.Revit.DB;

public class RevitMaterialExtractor
{
    public class MaterialItemDto
    {
        public string material_id { get; set; }
        public string name { get; set; }
        public string category { get; set; }
        public List<int> color_rgb { get; set; }
        public double? transparency { get; set; }
        public double? roughness { get; set; }
        public bool is_surface_finish { get; set; } = true;
        public string confidence { get; set; } = "high";
    }

    public static List<MaterialItemDto> ExtractVisibleMaterials(Document doc, View3D view3d)
    {
        var result = new Dictionary<ElementId, MaterialItemDto>();

        // Lấy tất cả elements hiển thị trong View3D
        var collector = new FilteredElementCollector(doc, view3d.Id)
            .WhereElementIsNotElementType();

        foreach (Element elem in collector)
        {
            if (elem.Category == null) continue;
            string categoryName = elem.Category.Name;

            ICollection<ElementId> materialIds = elem.GetMaterialIds(false);
            foreach (ElementId matId in materialIds)
            {
                if (matId == ElementId.InvalidElementId || result.ContainsKey(matId))
                    continue;

                Material mat = doc.GetElement(matId) as Material;
                if (mat == null) continue;

                var item = new MaterialItemDto
                {
                    material_id = $"mat_{mat.Id.IntegerValue}",
                    name = mat.Name,
                    category = categoryName,
                    color_rgb = new List<int> { mat.Color.Red, mat.Color.Green, mat.Color.Blue },
                    transparency = Math.Round((double)mat.Transparency / 100.0, 2),
                    roughness = Math.Round((double)mat.Shininess / 128.0, 2),
                    confidence = "high"
                };

                result[matId] = item;
                if (result.Count >= 50) break; // Giới hạn tối đa 50 vật liệu tiêu biểu
            }

            if (result.Count >= 50) break;
        }

        return new List<MaterialItemDto>(result.Values);
    }
}
```

---

## 4. Chiến Lược Polling & Quản Lý Vòng Đời Render (C# HttpClient)

```csharp
using System;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

public class RevitRenderManager
{
    private readonly HttpClient _httpClient;
    private readonly string _baseUrl;

    public RevitRenderManager(HttpClient httpClient, string baseUrl = "https://app.bimautomation.solutions")
    {
        _httpClient = httpClient;
        _baseUrl = baseUrl;
    }

    public async Task<byte[]> ExecuteOneClickRenderAsync(
        string bundleJson,
        string authToken,
        IProgress<int> progressReporter,
        CancellationToken ct)
    {
        // 1. Submit Bundle
        var submitRequest = new HttpRequestMessage(HttpMethod.Post, $"{_baseUrl}/api/v1/rendering/bundles/submit")
        {
            Content = new StringContent(bundleJson, Encoding.UTF8, "application/json")
        };
        submitRequest.Headers.Add("Authorization", $"Bearer {authToken}");

        var submitResp = await _httpClient.SendAsync(submitRequest, ct);
        submitResp.EnsureSuccessStatusCode();

        using var submitDoc = JsonDocument.Parse(await submitResp.Content.ReadAsStringAsync());
        string jobId = submitDoc.RootElement.GetProperty("job_id").GetString();

        // 2. Polling Loop
        int timeoutSeconds = 120;
        var startTime = DateTime.UtcNow;

        while ((DateTime.UtcNow - startTime).TotalSeconds < timeoutSeconds)
        {
            ct.ThrowIfCancellationRequested();
            await Task.Delay(2500, ct); // Polling mỗi 2.5s

            var pollReq = new HttpRequestMessage(HttpMethod.Get, $"{_baseUrl}/api/v1/rendering/jobs/{jobId}");
            pollReq.Headers.Add("Authorization", $"Bearer {authToken}");

            var pollResp = await _httpClient.SendAsync(pollReq, ct);
            if (!pollResp.IsSuccessStatusCode) continue;

            using var pollDoc = JsonDocument.Parse(await pollResp.Content.ReadAsStringAsync());
            var root = pollDoc.RootElement;
            string status = root.GetProperty("status").GetString();
            int progress = root.GetProperty("progress").GetInt32();

            progressReporter?.Report(progress);

            if (status == "SUCCEEDED")
            {
                // 3. Tải Output Image
                var outReq = new HttpRequestMessage(HttpMethod.Get, $"{_baseUrl}/api/v1/rendering/jobs/{jobId}/output");
                outReq.Headers.Add("Authorization", $"Bearer {authToken}");

                var outResp = await _httpClient.SendAsync(outReq, ct);
                outResp.EnsureSuccessStatusCode();
                return await outResp.Content.ReadAsByteArrayAsync();
            }
            else if (status == "FAILED" || status == "CANCELLED")
            {
                string errMsg = root.TryGetProperty("error", out var errProp) ? errProp.GetString() : "Quá trình render thất bại.";
                throw new InvalidOperationException($"Lỗi render: {errMsg}");
            }
        }

        throw new TimeoutException("Hết thời gian chờ render (120s). Vui lòng kiểm tra lại.");
    }
}
```

---

## 5. Synthetic Test Fixture (JSON Mẫu Kiểm Thử Trực Tiếp)

Lập trình viên add-in có thể dùng payload mẫu sau để test cURL hoặc Postman:

```bash
curl -X POST "https://app.bimautomation.solutions/api/v1/rendering/bundles/submit" \
  -H "Authorization: Bearer <YOUR_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "identification": {
      "schema_version": "1.0.0",
      "bundle_id": "bnd_mock_test_001",
      "client_request_id": "req_revit_mock_001",
      "revit_version": "2024.2",
      "addin_version": "1.0.0",
      "view_name": "{3D - Mock View}"
    },
    "camera": {
      "projection_type": "perspective",
      "width_px": 1280,
      "height_px": 720
    },
    "images": [
      {
        "role": "primary_rgb",
        "mime_type": "image/png",
        "width_px": 1280,
        "height_px": 720,
        "data_base64": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
      }
    ],
    "bim_context": {
      "materials": [
        {
          "material_id": "mat-001",
          "name": "Oak Wood Flooring",
          "color_rgb": [200, 160, 120],
          "confidence": "high"
        }
      ]
    },
    "options": {
      "view_type": "auto",
      "geometry_mode": "strict",
      "quality": "preview_1k"
    }
  }'
```

---

## 6. Danh Mục Kiểm Tra (Checklist) Cho Lập Trình Viên Revit Add-In

- [ ] **Kiểm tra View hợp lệ**: Chỉ cho phép nhấn "AI Render" khi `doc.ActiveView is View3D` và không phải View 2D/Sheet/Schedule.
- [ ] **Đồng bộ độ phân giải**: Đảm bảo `width_px` và `height_px` của `primary_rgb` và `edge_pass` (nếu có) phải trùng khớp tuyệt đối (ví dụ cùng 1280x720 hoặc 1920x1080).
- [ ] **Đảm bảo tính lũy thừa**: Khởi tạo `client_request_id = Guid.NewGuid().ToString()` cho mỗi lượt bấm render mới. Không đổi ID này khi retry do mất mạng tạm thời.
- [ ] **Khôi phục View Revit**: Sử dụng `Transaction` và gọi `t.RollBack()` sau khi xuất ảnh để không làm thay đổi trạng thái DisplayStyle trên màn hình của người dùng.
- [ ] **Polling văn minh**: Đặt khoảng cách polling tối thiểu 2.0s – 3.0s, dừng ngay lập tức khi nhận được `SUCCEEDED`, `FAILED` hoặc `CANCELLED`.
- [ ] **Nút Hủy (Cancel)**: Cung cấp nút "Hủy tác vụ" trên hộp thoại tiến độ và gọi `POST /api/v1/rendering/jobs/{job_id}/cancel`.
- [ ] **Tương thích UI**: Sau khi có mảng byte ảnh trả về từ endpoint `/output`, chuyển đổi thành `BitmapImage` và hiển thị trên WPF Dialog hoặc DockablePane để người dùng xem trước, Lưu file hoặc Chèn vào Revit Drawing Sheet.
