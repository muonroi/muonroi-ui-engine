namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// The built-in node catalog served when the host does not supply its own.
/// It is a starting point: append host nodes via
/// <see cref="MuonroiUiEngineOptions.AdditionalNodes"/> or replace the whole
/// catalog via <see cref="MuonroiUiEngineOptions.CatalogProvider"/>.
/// </summary>
public static class MuonroiDefaultCatalog
{
    private static MuonroiLocalizedText T(string vi, string en) => new(vi, en);

    private static MuonroiUiPorts Ports(bool input = true, params MuonroiUiPort[] outputs) => new()
    {
        Inputs = input ? [new MuonroiUiPort("input", "Đầu vào", "Input")] : [],
        Outputs = outputs.Length > 0 ? outputs : [new MuonroiUiPort("output", "Tiếp theo", "Next")]
    };

    private static MuonroiUiConfigField Field(
        string key, string type, string vi, string en, string descVi, string descEn,
        bool required = false, object? @default = null) => new()
        {
            Key = key,
            Type = type,
            Required = required,
            Default = @default,
            Label = T(vi, en),
            Description = T(descVi, descEn)
        };

    /// <summary>Creates a fresh copy of the default contract (safe to mutate).</summary>
    public static MuonroiUiContract Create(string? appId = null) => new()
    {
        ContractVersion = "1.0",
        AppId = appId,
        Nodes =
        [
            new MuonroiUiNodeDef
            {
                Type = "manual-trigger",
                Label = T("Bắt đầu thủ công", "Manual trigger"),
                Group = T("Kích hoạt", "Triggers"),
                Description = T("Chạy quy trình khi người dùng bấm chạy", "Start the workflow on demand"),
                Icon = "play",
                Ports = Ports(input: false),
                Config = []
            },
            new MuonroiUiNodeDef
            {
                Type = "webhook-trigger",
                Label = T("Webhook", "Webhook trigger"),
                Group = T("Kích hoạt", "Triggers"),
                Description = T("Chạy quy trình khi hệ thống ngoài gửi dữ liệu tới", "Start when an external system posts data"),
                Icon = "webhook",
                Ports = Ports(input: false),
                Config =
                [
                    Field("secret", "string", "Khóa bí mật", "Secret",
                        "Khóa dùng để kiểm tra chữ ký của dữ liệu gửi tới", "Key used to verify the incoming signature")
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "condition",
                Label = T("Điều kiện", "Condition"),
                Group = T("Logic", "Logic"),
                Description = T("Rẽ nhánh Đúng/Sai theo biểu thức", "Branch on an expression (true/false)"),
                Icon = "branch",
                Ports = Ports(outputs:
                [
                    new MuonroiUiPort("true", "Đúng", "True"),
                    new MuonroiUiPort("false", "Sai", "False")
                ]),
                Config =
                [
                    new MuonroiUiConfigField
                    {
                        Key = "expression",
                        Type = "string",
                        Required = true,
                        Label = T("Biểu thức", "Expression"),
                        Description = T("Ví dụ: total >= 100", "Example: total >= 100"),
                        Expression = new MuonroiUiExpressionMeta
                        {
                            Format = "fact",
                            Operators = [">=", "<=", "==", "!=", "and", "or"]
                        }
                    }
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "set-variable",
                Label = T("Gán giá trị", "Set variable"),
                Group = T("Logic", "Logic"),
                Description = T("Tính và lưu một giá trị cho các bước sau", "Compute and store a value for later steps"),
                Icon = "variable",
                Ports = Ports(),
                Config =
                [
                    Field("name", "string", "Tên giá trị", "Name", "Tên để bước sau dùng lại", "Name later steps reference", required: true),
                    new MuonroiUiConfigField
                    {
                        Key = "value",
                        Type = "string",
                        Required = true,
                        Label = T("Giá trị / biểu thức", "Value / expression"),
                        Description = T("Giá trị cố định hoặc biểu thức theo dữ liệu", "A fixed value or an expression over facts"),
                        Expression = new MuonroiUiExpressionMeta { Format = "{{fact}}", Operators = ["+", "-", "*", "/"] }
                    }
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "http-request",
                Label = T("Gọi API (HTTP)", "HTTP request"),
                Group = T("Tích hợp", "Integrations"),
                Description = T("Gọi một API bên ngoài và lưu kết quả", "Call an external API and store the response"),
                Icon = "globe",
                Ports = Ports(),
                Config =
                [
                    new MuonroiUiConfigField
                    {
                        Key = "method",
                        Type = "select",
                        Required = true,
                        Default = "GET",
                        Label = T("Phương thức", "Method"),
                        Description = T("Cách gọi API", "HTTP method"),
                        Options =
                        [
                            new MuonroiUiConfigFieldOption { Value = "GET", Label = T("Lấy dữ liệu (GET)", "Get data (GET)") },
                            new MuonroiUiConfigFieldOption { Value = "POST", Label = T("Gửi dữ liệu (POST)", "Send data (POST)") },
                            new MuonroiUiConfigFieldOption { Value = "PUT", Label = T("Cập nhật (PUT)", "Update (PUT)") },
                            new MuonroiUiConfigFieldOption { Value = "DELETE", Label = T("Xóa (DELETE)", "Delete (DELETE)") }
                        ]
                    },
                    Field("url", "string", "Địa chỉ API", "URL", "Địa chỉ đầy đủ, bắt đầu bằng https://", "Full URL, starting with https://", required: true),
                    new MuonroiUiConfigField
                    {
                        Key = "apiKey",
                        Type = "string",
                        Secret = true,
                        Label = T("Khóa API", "API key"),
                        Description = T("Khóa gửi kèm khi gọi API (nếu có)", "Key sent with the request, if any")
                    },
                    Field("body", "text", "Nội dung gửi (JSON)", "Request body (JSON)",
                        "Nội dung gửi đi, có thể chèn dữ liệu bằng {{tên}}", "Body to send; insert facts with {{name}}")
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "decision-table",
                Label = T("Bảng quyết định", "Decision table"),
                Group = T("Logic", "Logic"),
                Description = T("Tra bảng luật để ra kết quả", "Evaluate a decision table"),
                Icon = "table",
                Ports = Ports(),
                Config =
                [
                    new MuonroiUiConfigField
                    {
                        Key = "tableId",
                        Type = "select",
                        Required = true,
                        OptionsSource = "decisionTables",
                        Label = T("Bảng quyết định", "Decision table"),
                        Description = T("Chọn bảng luật đã tạo", "Pick an existing decision table")
                    }
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "generate-pdf",
                Label = T("Tạo PDF", "Generate PDF"),
                Group = T("Tài liệu", "Documents"),
                Description = T("Tạo file PDF từ mẫu và dữ liệu quy trình", "Render a PDF from a template and workflow data"),
                Icon = "file",
                Ports = Ports(),
                Config =
                [
                    new MuonroiUiConfigField
                    {
                        Key = "templateId",
                        Type = "select",
                        Required = true,
                        OptionsSource = "pdfTemplates",
                        Label = T("Mẫu PDF", "PDF template"),
                        Description = T("Chọn mẫu tài liệu đã thiết kế", "Pick a designed document template")
                    },
                    Field("fileName", "string", "Tên file", "File name", "Tên file PDF tạo ra", "Name of the generated PDF", @default: "document.pdf")
                ]
            },
            new MuonroiUiNodeDef
            {
                Type = "end",
                Label = T("Kết thúc", "End"),
                Group = T("Logic", "Logic"),
                Description = T("Kết thúc quy trình", "End the workflow"),
                Icon = "stop",
                Ports = new MuonroiUiPorts
                {
                    Inputs = [new MuonroiUiPort("input", "Đầu vào", "Input")],
                    Outputs = []
                },
                Config = []
            }
        ],
        GraphSchema = new Dictionary<string, object?>
        {
            ["type"] = "object",
            ["required"] = new[] { "nodes", "edges" },
            ["properties"] = new Dictionary<string, object?>
            {
                ["nodes"] = new Dictionary<string, object?> { ["type"] = "array" },
                ["edges"] = new Dictionary<string, object?> { ["type"] = "array" }
            }
        },
        FactRules =
        [
            "Fact names are dot paths, e.g. order.total.",
            "Each node may publish facts for downstream nodes."
        ],
        ValidationRules =
        [
            "Every node type must exist in the contract catalog.",
            "Condition nodes need both a true and a false edge (or an explicit end)."
        ],
        ErrorCodes =
        [
            new MuonroiUiContractErrorCode
            {
                Code = "unauthorized",
                Message = T("Bạn cần đăng nhập để tiếp tục.", "You need to sign in to continue."),
                Guidance = T("Đăng nhập rồi thử lại.", "Sign in and try again.")
            },
            new MuonroiUiContractErrorCode
            {
                Code = "signing_key_not_configured",
                Message = T("Máy chủ chưa cấu hình khóa ký.", "The server signing key is not configured."),
                Guidance = T("Quản trị viên cần đặt MUONROI_UI_SIGNING_KEY.", "An administrator must set MUONROI_UI_SIGNING_KEY.")
            }
        ]
    };
}
