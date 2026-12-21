namespace Muonroi.Ui.Engine.Mvc;

/// <summary>
/// C# mirror of the <c>@muonroi/ui-engine-contract</c> <c>UiContract</c> shape
/// (contractVersion 1.0). Serialized as camelCase JSON by the host endpoints.
/// </summary>
public sealed class MuonroiUiContract
{
    /// <summary>Contract version, e.g. "1.0".</summary>
    public string ContractVersion { get; set; } = "1.0";

    /// <summary>Optional application id.</summary>
    public string? AppId { get; set; }

    /// <summary>Optional generation timestamp (ISO 8601). Omit for a stable ETag.</summary>
    public string? GeneratedAt { get; set; }

    /// <summary>Node catalog rendered as palette + config forms.</summary>
    public IList<MuonroiUiNodeDef> Nodes { get; set; } = [];

    /// <summary>JSON Schema object describing a workflow graph document.</summary>
    public IDictionary<string, object?> GraphSchema { get; set; } = new Dictionary<string, object?>();

    /// <summary>Human/agent-readable rules for facts.</summary>
    public IList<string> FactRules { get; set; } = [];

    /// <summary>Human/agent-readable validation rules for graphs.</summary>
    public IList<string> ValidationRules { get; set; } = [];

    /// <summary>Machine-readable error codes the backend can return.</summary>
    public IList<MuonroiUiContractErrorCode> ErrorCodes { get; set; } = [];
}

/// <summary>Localized label/description pair (Vietnamese + English).</summary>
public sealed class MuonroiLocalizedText
{
    /// <summary>Creates an empty localized text.</summary>
    public MuonroiLocalizedText()
    {
    }

    /// <summary>Creates a localized text.</summary>
    public MuonroiLocalizedText(string vi, string en)
    {
        Vi = vi;
        En = en;
    }

    /// <summary>Vietnamese text.</summary>
    public string Vi { get; set; } = string.Empty;

    /// <summary>English text.</summary>
    public string En { get; set; } = string.Empty;
}

/// <summary>A node input/output port, e.g. kind "true" / "false" on a condition.</summary>
public sealed class MuonroiUiPort
{
    /// <summary>Creates an empty port.</summary>
    public MuonroiUiPort()
    {
    }

    /// <summary>Creates a port.</summary>
    public MuonroiUiPort(string kind, string vi, string en)
    {
        Kind = kind;
        Label = new MuonroiLocalizedText(vi, en);
    }

    /// <summary>Port kind, e.g. "input", "output", "true", "false", "error".</summary>
    public string Kind { get; set; } = string.Empty;

    /// <summary>Port label.</summary>
    public MuonroiLocalizedText Label { get; set; } = new();
}

/// <summary>Input/output ports of a node definition.</summary>
public sealed class MuonroiUiPorts
{
    /// <summary>Input ports.</summary>
    public IList<MuonroiUiPort> Inputs { get; set; } = [];

    /// <summary>Output ports.</summary>
    public IList<MuonroiUiPort> Outputs { get; set; } = [];
}

/// <summary>One labeled option of a select config field (stored value stays the code).</summary>
public sealed class MuonroiUiConfigFieldOption
{
    /// <summary>Stored value (string, number or boolean).</summary>
    public object? Value { get; set; }

    /// <summary>Friendly label shown instead of the raw code.</summary>
    public MuonroiLocalizedText? Label { get; set; }
}

/// <summary>Expression-picker metadata for a config field that references facts.</summary>
public sealed class MuonroiUiExpressionMeta
{
    /// <summary>Insert template; the word <c>fact</c> is the fact-name placeholder.</summary>
    public string Format { get; set; } = "{{fact}}";

    /// <summary>Operator tokens offered as insert chips.</summary>
    public IList<string>? Operators { get; set; }
}

/// <summary>Validation rules for a config field.</summary>
public sealed class MuonroiUiConfigFieldValidation
{
    /// <summary>Minimum numeric value.</summary>
    public double? Min { get; set; }

    /// <summary>Maximum numeric value.</summary>
    public double? Max { get; set; }

    /// <summary>Regular expression the value must match.</summary>
    public string? Pattern { get; set; }

    /// <summary>Localized validation message.</summary>
    public MuonroiLocalizedText? Message { get; set; }
}

/// <summary>One config field of a node definition; renderers build the form from these.</summary>
public sealed class MuonroiUiConfigField
{
    /// <summary>Config key stored in the graph document.</summary>
    public string Key { get; set; } = string.Empty;

    /// <summary>Field type: "string", "number", "boolean", "select" or "text".</summary>
    public string Type { get; set; } = "string";

    /// <summary>Whether a value is required.</summary>
    public bool Required { get; set; }

    /// <summary>Default value.</summary>
    public object? Default { get; set; }

    /// <summary>Static options: plain strings or labeled options.</summary>
    public IList<object>? Options { get; set; }

    /// <summary>Named dynamic option source resolved via <c>GET {prefix}/options</c>.</summary>
    public string? OptionsSource { get; set; }

    /// <summary>Expression-picker metadata, when the value references facts.</summary>
    public MuonroiUiExpressionMeta? Expression { get; set; }

    /// <summary>Sensitive value: renderers mask it with a show/hide toggle.</summary>
    public bool? Secret { get; set; }

    /// <summary>Validation rules.</summary>
    public MuonroiUiConfigFieldValidation? Validation { get; set; }

    /// <summary>Field label.</summary>
    public MuonroiLocalizedText Label { get; set; } = new();

    /// <summary>Field description/help text.</summary>
    public MuonroiLocalizedText Description { get; set; } = new();

    /// <summary>Example value.</summary>
    public object? Example { get; set; }
}

/// <summary>One node type in the catalog (palette entry + ports + config form).</summary>
public sealed class MuonroiUiNodeDef
{
    /// <summary>Stable node type id, e.g. "condition", "http-request".</summary>
    public string Type { get; set; } = string.Empty;

    /// <summary>Node label.</summary>
    public MuonroiLocalizedText Label { get; set; } = new();

    /// <summary>Palette group.</summary>
    public MuonroiLocalizedText Group { get; set; } = new();

    /// <summary>Node description.</summary>
    public MuonroiLocalizedText Description { get; set; } = new();

    /// <summary>Input/output ports.</summary>
    public MuonroiUiPorts Ports { get; set; } = new();

    /// <summary>Config fields.</summary>
    public IList<MuonroiUiConfigField> Config { get; set; } = [];

    /// <summary>Optional inline-SVG icon name (not an emoji).</summary>
    public string? Icon { get; set; }
}

/// <summary>A machine-readable error code published in the contract.</summary>
public sealed class MuonroiUiContractErrorCode
{
    /// <summary>Stable error code.</summary>
    public string Code { get; set; } = string.Empty;

    /// <summary>Localized message.</summary>
    public MuonroiLocalizedText Message { get; set; } = new();

    /// <summary>Optional localized guidance on how to fix it.</summary>
    public MuonroiLocalizedText? Guidance { get; set; }
}
