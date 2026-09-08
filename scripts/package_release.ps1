[CmdletBinding()]
param(
    [string]$SourceRoot,
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if ([string]::IsNullOrWhiteSpace($SourceRoot)) {
    $SourceRoot = Split-Path -Parent $PSScriptRoot
}
$resolvedSource = (Resolve-Path -LiteralPath $SourceRoot).Path
if ([string]::IsNullOrWhiteSpace($OutputPath)) {
    $OutputPath = Join-Path $resolvedSource 'dist\antigravity-ide-cn-2.5.5.zip'
}
$resolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$outputDirectory = Split-Path -Parent $resolvedOutput
$stagingRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("antigravity-ide-cn-release-" + [guid]::NewGuid().ToString('N'))
$candidateZip = Join-Path ([System.IO.Path]::GetTempPath()) ("antigravity-ide-cn-" + [guid]::NewGuid().ToString('N') + '.zip')

$rulesRoot = Join-Path $resolvedSource 'translations\rules'
$rulesRootFull = [System.IO.Path]::GetFullPath($rulesRoot).TrimEnd('\')
$indexRelative = 'translations/rules/index.json'
$indexPath = Join-Path $resolvedSource ($indexRelative -replace '/', '\')
$legacyRulesPath = Join-Path $resolvedSource 'translations\patch_rules.json'
$ruleModules = @('out_main', 'jetski_main', 'workbench', 'antigravity_extension')
$declaredRuleFiles = New-Object System.Collections.Generic.List[string]
$declaredRuleFileSet = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

function Assert-NoReparseAncestors {
    param(
        [Parameter(Mandatory = $true)][string]$TargetPath,
        [Parameter(Mandatory = $true)][string]$BoundaryPath,
        [Parameter(Mandatory = $true)][string]$Label
    )

    $targetFull = [System.IO.Path]::GetFullPath($TargetPath)
    $boundaryFull = [System.IO.Path]::GetFullPath($BoundaryPath).TrimEnd('\')
    $boundaryPrefix = $boundaryFull + '\'
    if (-not ($targetFull.Equals($boundaryFull, [System.StringComparison]::OrdinalIgnoreCase) -or $targetFull.StartsWith($boundaryPrefix, [System.StringComparison]::OrdinalIgnoreCase))) {
        throw "路径超出校验边界：$Label"
    }

    $current = $targetFull
    while ($true) {
        if (-not (Test-Path -LiteralPath $current)) {
            throw "路径不存在：$Label"
        }
        $item = Get-Item -LiteralPath $current -Force
        if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "路径不能包含重解析链接：$Label"
        }
        if ($current.Equals($boundaryFull, [System.StringComparison]::OrdinalIgnoreCase)) {
            break
        }
        $parent = [System.IO.Path]::GetDirectoryName($current)
        if ([string]::IsNullOrEmpty($parent) -or -not ($parent.Equals($boundaryFull, [System.StringComparison]::OrdinalIgnoreCase) -or $parent.StartsWith($boundaryPrefix, [System.StringComparison]::OrdinalIgnoreCase))) {
            throw "路径祖先超出校验边界：$Label"
        }
        $current = $parent
    }
}

if (Test-Path -LiteralPath $legacyRulesPath -PathType Leaf) {
    throw '规则旧聚合源仍存在，禁止与有序分片混放：translations/patch_rules.json'
}
if (-not (Test-Path -LiteralPath $indexPath -PathType Leaf)) {
    throw '缺少规则索引：translations/rules/index.json'
}
if (-not (Test-Path -LiteralPath $rulesRoot -PathType Container)) {
    throw '缺少规则分片目录：translations/rules'
}
Assert-NoReparseAncestors -TargetPath $indexPath -BoundaryPath $resolvedSource -Label $indexRelative

try {
    $index = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8 | ConvertFrom-Json
}
catch {
    throw "规则索引 JSON 无效：$($_.Exception.Message)"
}
if ($null -eq $index -or $index -is [System.Array]) {
    throw '规则索引顶层必须是模块对象'
}
$actualModules = @($index.PSObject.Properties.Name)
if ((@($actualModules | Sort-Object) -join '|') -ne (@($ruleModules | Sort-Object) -join '|')) {
    throw "规则索引模块必须恰好为：$($ruleModules -join ', ')"
}

foreach ($module in $ruleModules) {
    $moduleProperty = $index.PSObject.Properties[$module]
    if ($null -eq $moduleProperty) {
        throw "规则索引缺少模块：$module"
    }
    if ($moduleProperty.Value -isnot [System.Array]) {
        throw "规则索引模块必须是分片路径数组：$module"
    }
    $shardPaths = @($moduleProperty.Value)
    if ($shardPaths.Count -eq 0) {
        throw "规则索引模块没有分片：$module"
    }
    foreach ($relative in $shardPaths) {
        if ($relative -isnot [string] -or [string]::IsNullOrWhiteSpace($relative)) {
            throw "规则分片路径无效：$module"
        }
        if ($relative.Contains(':') -or $relative.Contains('\') -or $relative.StartsWith('/') -or $relative.StartsWith('../') -or $relative.Contains('/../') -or $relative.Contains('/./') -or $relative.EndsWith('/.') -or $relative.StartsWith('./')) {
            throw "规则分片路径越界或不是正斜杠相对路径：$relative"
        }
        $parts = $relative.Split('/')
        if (@($parts | Where-Object { [string]::IsNullOrEmpty($_) -or $_ -eq '.' -or $_ -eq '..' }).Count -gt 0) {
            throw "规则分片路径包含非法路径段：$relative"
        }
        if (-not $relative.EndsWith('.json') -or -not $relative.StartsWith("$module/")) {
            throw "规则分片必须是 $module/ 下的 JSON：$relative"
        }
        $declaredRelative = "translations/rules/$relative"
        if (-not $declaredRuleFileSet.Add($declaredRelative)) {
            throw "规则索引重复分片路径：$relative"
        }
        $declaredRuleFiles.Add($declaredRelative)
        $shardPath = Join-Path $rulesRoot ($relative -replace '/', '\')
        $shardFull = [System.IO.Path]::GetFullPath($shardPath)
        if (-not $shardFull.StartsWith("$rulesRootFull\", [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "规则分片路径超出规则目录：$relative"
        }
        if (-not (Test-Path -LiteralPath $shardFull -PathType Leaf)) {
            throw "缺少规则分片：$relative"
        }
        Assert-NoReparseAncestors -TargetPath $shardFull -BoundaryPath $resolvedSource -Label "translations/rules/$relative"
        try {
            $shard = Get-Content -LiteralPath $shardFull -Raw -Encoding UTF8 | ConvertFrom-Json
        }
        catch {
            throw "规则分片 JSON 无效：$relative；$($_.Exception.Message)"
        }
        if ($null -eq $shard -or $shard -isnot [System.Array] -or $shard.Count -eq 0) {
            throw "规则分片必须是非空数组：$relative"
        }
    }
}

$allowedRuleFiles = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
$allowedRuleFiles.Add('index.json') | Out-Null
foreach ($relative in $declaredRuleFiles) {
    $allowedRuleFiles.Add($relative.Substring('translations/rules/'.Length)) | Out-Null
}
$allRuleFiles = @(Get-ChildItem -LiteralPath $rulesRoot -Recurse -File)
foreach ($file in $allRuleFiles) {
    if (($file.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw "规则文件不能是重解析链接：$($file.FullName)"
    }
    $relative = $file.FullName.Substring($rulesRootFull.Length + 1).Replace('\', '/')
    if (-not $allowedRuleFiles.Contains($relative)) {
        throw "规则目录存在未声明文件：translations/rules/$relative"
    }
}

$runtimeFiles = @(
    'patch_core.js',
    'patch_cli.js',
    'rules_loader.js',
    '安装中文汉化.bat',
    '安装中文汉化.command',
    '恢复官方英文.bat',
    '恢复官方英文.command',
    $indexRelative
)
$runtimeFiles += $declaredRuleFiles

try {
    New-Item -ItemType Directory -Path $stagingRoot | Out-Null

    foreach ($relativePath in $runtimeFiles) {
        $source = Join-Path $resolvedSource $relativePath
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
            throw "缺少运行时文件：$relativePath"
        }
        $destination = Join-Path $stagingRoot $relativePath
        New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
        Copy-Item -LiteralPath $source -Destination $destination
    }

    $extensionRoot = Join-Path $resolvedSource 'translations\extensions'
    $extensionFiles = @(Get-ChildItem -LiteralPath $extensionRoot -File -Filter '*.i18n.json' | Sort-Object Name)
    if ($extensionFiles.Count -eq 0) {
        throw 'translations/extensions 中没有可发布的 .i18n.json 文件。'
    }
    $extensionDestination = Join-Path $stagingRoot 'translations\extensions'
    New-Item -ItemType Directory -Path $extensionDestination -Force | Out-Null
    foreach ($file in $extensionFiles) {
        Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $extensionDestination $file.Name)
    }

    Get-ChildItem -LiteralPath $stagingRoot | Compress-Archive -DestinationPath $candidateZip -CompressionLevel Optimal
    New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
    if (Test-Path -LiteralPath $resolvedOutput) {
        Remove-Item -LiteralPath $resolvedOutput -Force
    }
    Move-Item -LiteralPath $candidateZip -Destination $resolvedOutput

    $stream = [System.IO.File]::OpenRead($resolvedOutput)
    try {
        $sha256 = [System.Security.Cryptography.SHA256]::Create()
        try {
            $hash = ([System.BitConverter]::ToString($sha256.ComputeHash($stream))).Replace('-', '').ToLowerInvariant()
        }
        finally {
            $sha256.Dispose()
        }
    }
    finally {
        $stream.Dispose()
    }
    Write-Output "已生成：$resolvedOutput"
    Write-Output "SHA-256：$hash"
}
finally {
    if (Test-Path -LiteralPath $stagingRoot) {
        Remove-Item -LiteralPath $stagingRoot -Recurse -Force
    }
    if (Test-Path -LiteralPath $candidateZip) {
        Remove-Item -LiteralPath $candidateZip -Force
    }
}
