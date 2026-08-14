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

$runtimeFiles = @(
    'patch_core.js',
    'patch_cli.js',
    '安装中文汉化.bat',
    '安装中文汉化.command',
    '恢复官方英文.bat',
    '恢复官方英文.command',
    'translations\patch_rules.json'
)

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
