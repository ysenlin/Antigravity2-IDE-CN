'use strict';

// Frontend authorization is independent of the backend version.
const FRONTEND_PROFILES = Object.freeze([
    Object.freeze({ sourceSha256: "c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913", rulesModule: "agy_hub_web",
        rulesSha256: "5f02d187993cde3f9661f7bd8c6046bd97d2ecf17996da157b06f7146853cf3f", cacheSha256: "8770e93fc4a44b186141877545929f3f3e7c2f9d91d805a1a9d35247a8835842" }),
    Object.freeze({ sourceSha256: "b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f", rulesModule: "agy_hub_web_macos150",
        rulesSha256: "87b4c91cdbad4c301607f1b54612d1f746177d1ad2d55749b2f9e569e3ba995e", cacheSha256: "11b933d0fff662e5c82541707c63419f49405f0d049251fa57e829c3d29c29cf" }),
    Object.freeze({ sourceSha256: 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913', rulesModule: 'agy_hub_web',
        rulesSha256: '8fb2e827e38179f8481ce2a15d101d082f779b9a7715c784edfd4e0b1af22d40', cacheSha256: '4466e569bf274a9444a30d1148265b275203e9ac7ed417d9a9464cc74b9c96f3' }),
    Object.freeze({ sourceSha256: 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f', rulesModule: 'agy_hub_web_macos150',
        rulesSha256: '8138c99195b7576228637e9a8757969f81cf01016c4561184aa0bb62a9e1c3b4', cacheSha256: 'df0d311df83c838ab1fc89f84dbe6333791c8e732810545f25b993446e5f6441' }),
    Object.freeze({ sourceSha256: 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913', rulesModule: 'agy_hub_web',
        rulesSha256: 'f2196e21bd6ada94cb85bd29be280375d14561adf712c2f86c2186c42af33581', cacheSha256: '1a5171e3e70787c4dcfbaf89fb863c62893a3ab3c2342617f78483ffcb191016' }),
    Object.freeze({ sourceSha256: 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f', rulesModule: 'agy_hub_web_macos150',
        rulesSha256: '763c0157276d579abdef1ca3550a31054cb15349a346ede4607fa9c9e36c5bd7', cacheSha256: '361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7' }),
]);

// Legacy offline bootstrap pins. New Windows releases are admitted by the CLI.
const LEGACY_PROFILES = Object.freeze([Object.freeze({
    id: 'darwin-arm64-1.5.0', version: '1.5.0', platform: 'darwin', arch: 'arm64', rulesModule: 'agy_hub_web_macos150',
    ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd',
    officialSha512: '7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34',
    officialSha256: 'e61679b8ba54abae9a56534208e21f65e1dede6e4eb0144dbd64535f42d07724',
    transport: Object.freeze({ format: 'tar.gz', entry: 'antigravity', maxArchiveBytes: 61387232, maxRawBytes: 201432752,
        sha512: '833a0a18a418f70b9fb8b2b1a4c4dc571f1b168b5104aa30379463695946ccc0201cd48f9cfd30231eb668ae6d07efe1b49a619ccaa14f7ee2861f9e049ee2be',
        sha256: '105fb4f6181665f85cea79a9a26ef9e106ea0666b9a0904bb63a45e64951286b',
    }),
    runtimeSha512: Object.freeze([
        '7b5736881569eab5cf51fb68a55b7f3319e31e0e916eea0c0f7fa4f956e74cd627ac9ae8ffd6c28bcfef91c4b0f4bbdc8daa5413553696d283cc3b4f7cad3e34',
        'e39b8c7d43a870d0dff2ab5750198847b0542c92204ae403e677e3d8233b7a89281204fe16a9d46cc719f1a51bc958bbf3ddeb62b3420c465a6bd9b6b52e778b',
    ]),
    sourceSha256: 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f',
    cacheSha256: '361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7',
    rulesSha256: '763c0157276d579abdef1ca3550a31054cb15349a346ede4607fa9c9e36c5bd7',
}), Object.freeze({
    id: 'win32-x64-1.4.12', version: '1.4.12', platform: 'win32', arch: 'x64', executableName: 'agy.exe', rulesModule: 'agy_hub_web',
    ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd',
    officialSha512: '6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082',
    officialSha256: 'b4bbcc9f65d355bc84523d4f43e1ead34992890baf60c24e4ccbf605e2da6858',
    maxRawBytes: 212941464,
    signerThumbprint: '607A3EDAA64933E94422FC8F0C80388E0590986C',
    runtimeSha512: Object.freeze([
        '6f44299b3b2f8ddb349f1e21bf07962c602a117adb62d7e81a4b041ede2067ec77ed26059f8636cb94295bfc9dd9f8ca9bf9ca4f4b4159ee6171a17a082c4082',
        '77d0f76880ac46533722b2d806795877a9259e12d378abf5386cbed30acac4c9f919639f43706ee68c7e459cf83ea08eb801d6ce56e98e85985ba797e1510fe9',
    ]),
    sourceSha256: 'c30421a32a0c473db20fc5fb1a6b5b644242684689dc6283ce701d7581df5913',
    cacheSha256: '1a5171e3e70787c4dcfbaf89fb863c62893a3ab3c2342617f78483ffcb191016',
    rulesSha256: 'f2196e21bd6ada94cb85bd29be280375d14561adf712c2f86c2186c42af33581',
}), Object.freeze({
    id: 'win32-x64-1.5.0', version: '1.5.0', platform: 'win32', arch: 'x64', executableName: 'agy.exe', rulesModule: 'agy_hub_web_macos150',
    ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd',
    officialSha512: '9877ace806be37a3b8a8165ce1f61016d07955ec4306219051f90f4749a38727d61ef2d1a6441270684cea7fd2733c8a8524170ec9ff301b1b6a6b9c543d864e',
    officialSha256: '48e846b330280ce5fe9550915d8d5dc98fb2c6a307bdc6038562a84192517554',
    maxRawBytes: 217286808,
    signerThumbprint: '607A3EDAA64933E94422FC8F0C80388E0590986C',
    runtimeSha512: Object.freeze([
        '9877ace806be37a3b8a8165ce1f61016d07955ec4306219051f90f4749a38727d61ef2d1a6441270684cea7fd2733c8a8524170ec9ff301b1b6a6b9c543d864e',
        '248ea2b4cc4e119a165f7afc9c3d805ce32ae1d3747ec484dc8d8570136419ae7ee703d38d934f247339625c9c2454c47ae7dbc3a459c24724079b7c49ef154b',
    ]),
    sourceSha256: 'b883ffb65dfb79ceef6a1dc07a5d4cbc4ffefb9d4f557a75238883708071dd9f',
    cacheSha256: '361cb5c6e0b24863bd6ad0e9f7ff63b1b1ea3e97cad38c6cbccad03e467917c7',
    rulesSha256: '763c0157276d579abdef1ca3550a31054cb15349a346ede4607fa9c9e36c5bd7',
})]);

// Keep published tuples intact; a frontend revision reuses their fixed raw and signature pins.
const MANAGED_PROFILES = Object.freeze([...LEGACY_PROFILES, ...LEGACY_PROFILES.flatMap(profile => FRONTEND_PROFILES
    .filter(frontend => frontend.sourceSha256 === profile.sourceSha256 && (frontend.rulesSha256 !== profile.rulesSha256 || frontend.cacheSha256 !== profile.cacheSha256))
    .map(frontend => Object.freeze({ ...profile, ...frontend,
        id: profile.id + '-frontend-' + require('node:crypto').createHash('sha256').update(JSON.stringify(frontend)).digest('hex') })))]);

module.exports = { MANAGED_PROFILES, FRONTEND_PROFILES };
