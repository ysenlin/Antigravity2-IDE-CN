'use strict';

const MANAGED_IDE_RELEASES = Object.freeze([
    Object.freeze({ ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd', legacyTitlePatchVersion: '2.6.0.1' }),
    Object.freeze({ ideVersion: '2.7.0', commit: '71bedb45923debaf49871bdcb7c7d3a47918e247' }),
    Object.freeze({ ideVersion: '2.8.0', commit: '8dc5315afe097a21a6cb38dda76edc0835dfabfa' }),
]);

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
    Object.freeze({ sourceSha256: 'aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706', rulesModule: 'agy_hub_web_151',
        rulesSha256: 'b1b32f52a047521b893cff19f1bde731af0cc4adbe0bb2a38d3a3228013f6e18', cacheSha256: '545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389' }),
    Object.freeze({ sourceSha256: 'aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706', rulesModule: 'agy_hub_web_151',
        rulesSha256: '46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7', cacheSha256: '545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389' }),
    Object.freeze({ sourceSha256: 'feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878', rulesModule: 'agy_hub_web_152',
        rulesSha256: '3f2512d12f054449f199807849b0418ebb8afb1502917dda647402075524eabd', cacheSha256: '63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac' }),
    Object.freeze({ sourceSha256: 'feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878', rulesModule: 'agy_hub_web_152',
        rulesSha256: 'c72a33f3e6e7f98a06e15ee8e6c7e18a6f0ecdd68fff19172d485a5accf7eeeb', cacheSha256: '63a0d43daab6e4ced1db85b1e74f837e82739ce6e957815dd164e88d6cccc2ac' }),
    Object.freeze({ sourceSha256: 'feeac4a0159aa5bbabc2a6d1028ced1a4219678635891c1cb575574de97e5878', rulesModule: 'agy_hub_web_152',
        rulesSha256: '64ae2f22fd6666aeb2d353273608b2c87be81a4aab1ff9671bf467096ffe7e7b', cacheSha256: 'ac60559f852f951f88eef4ac348a2e615d1bb068f663a338eb7e61b145d0e51a' }),
    Object.freeze({ sourceSha256: 'c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1', rulesModule: 'agy_hub_web_159',
        rulesSha256: '3e772758bfb82f6f9e262c120fe94664b69cd8a2159c50519b0fc9800c03d6fb', cacheSha256: 'eb8349a8b6f329b870c4280b263d4bffe47f78e35c7f126ffabc89b4828c9387' }),
    Object.freeze({ sourceSha256: 'c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1', rulesModule: 'agy_hub_web_159',
        rulesSha256: '28ea825fe8d931b21af3e6b8cf61c4d8a3dd614cb9eee17121bd30f1bef9c252', cacheSha256: '2fb6dddb9d83ff0ef3d789baa112155f80192f62aa6380b5a7bb7be7635931e5' }),
    Object.freeze({ sourceSha256: 'c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1', rulesModule: 'agy_hub_web_159',
        rulesSha256: 'c741625886dcabf2bdd6acb9362259c39743782f69d9c4606d74c5efdf22f952', cacheSha256: 'f0a0cf32daecb79673ee93153a013fefc46cec6ca4eb677147b1296d9a1efe07' }),
    Object.freeze({ sourceSha256: 'c3338e24f16fff5c72e3d46dc29389fd6b6bab2f839d5b254626e8bbd87627a1', rulesModule: 'agy_hub_web_159',
        rulesSha256: '80884263f85b6edda349fe5d5b494d2bd7db6bf22ea338fec768abb58c532d07', cacheSha256: 'e8b3f935203575d6f9a0ab6e49961c1915540f1f23971a0e784443de0c4aedca' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '3d4d3c5d4ab59c8c1bf119900f268658421d8118b5914de970d13baba252038b', cacheSha256: '0f0faad66c40fa593eb9f9a79f2d1fa54a3d7443b7dfe5f5cfd7172c1b8d33bb' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '839663e76e3d392cbf60f65fdd86c9c063b64a0c05b3c96ee9f543cce9cd4905', cacheSha256: 'ed5cd1d95d5c9ecae47da267c3e84a08f3580c41ec60cf8ec75bcfdbfe43d7d9' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '439005d6ef78047149cea9bf58a3876bf58b65f36c1a9be09dbbd5dd915ac3eb', cacheSha256: '1f43f957c63a1b4088f573bba769cd05396a6a8f480d40ae3735de14128bd2af' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '8f16ef7db90d7d0fa968e97e86ac202600fe6cf44e391f653e19a4be4b1a3250', cacheSha256: 'e6cace0d83546764f8e79a491950849d190f8f66462802e09c8e369244a1d059' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '08c7f94c793d2cc4a0d1e8c4c557b7e31f27f0856796c2e578ad4fea38a4ba02', cacheSha256: 'f10c153fcee92f895f4d54ebf6a67b1df2cbaef09254dead34d87e96ef3bbc26' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: '207fcc14340d1abe4a68ba3163115918c6abdcc13e68a31f58122b0a1c079936', cacheSha256: '442970fe2b8c1a3ca98048b5bde0b5ef8a8ba79cb3061332ba3c895d0ea1ae10' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: 'e4ae3ef99c6f22976b6bbf272c61a4074bb508e7f85205c8764f251b983f066c', cacheSha256: '791a406d49519e4ab88d0a37ca622623fe489ef82ad905a5932d099643127799' }),
    Object.freeze({ sourceSha256: '80bae21f2cf90c2a2fdad3aa6272b93437eea12f9e830fa80c96b4f830f4af61', rulesModule: 'agy_hub_web_1514',
        rulesSha256: 'a34391b08b13bc0c78744e20b0108344708a50d98e8e6c83ac3fc9d730269786', cacheSha256: 'db5a44896c2f0aabcc71ed26a6e21ff28404bbf9c4fe7c9c590f9524ac647144' }),
    Object.freeze({ sourceSha256: 'f039eca519f153aeac9a0f1d10abc7afd8ff4b8009ef78d684669a3c7955f54d', rulesModule: 'agy_hub_web_1515',
        rulesSha256: '356c98e447887299125e6f1fdbd8499090997613d3c31a87271e0efc57bd69c3', cacheSha256: '889e9d0927b7c7f78cfbdf57e9e55fbe86e44b966cd8073306841a73329e021c' }),
]);

// Source-maintained fixed backend pins. New Windows releases are admitted by the CLI.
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
}), Object.freeze({
    id: 'darwin-arm64-1.5.1', version: '1.5.1', platform: 'darwin', arch: 'arm64', rulesModule: 'agy_hub_web_151',
    ideVersion: '2.6.0', commit: '9e3a5da5d6731effd57d47d88bbe5df14ac6ccdd',
    officialSha512: '7143bd2e2ec0193fee9ae9c17e417ed5106e04a373dabcf9e488ce5efdaebb73513cf56d065d1e65bd6df448e97110427e515beca64966c9f009ea9a651e588e',
    officialSha256: '5ce7fbe126eb9abdc78634332a0a1bdd428327fba37ef7d1aeba7553eec55f3f',
    transport: Object.freeze({ format: 'tar.gz', entry: 'antigravity', maxArchiveBytes: 63804999, maxRawBytes: 203668048,
        sha512: '078399b392c3bfce70bc5d9fb1a447a4b0a2a26bd40c36148f4944028b8f21e358890d5b9bedcde69296677b1da2c026b4e283ae918823429c13b91ddcb913ce',
        sha256: '2179ba83eb5429ec19260d022196abb3cbe5e65e11e2c2ef2d19af564c1558db',
    }),
    runtimeSha512: Object.freeze([
        '7143bd2e2ec0193fee9ae9c17e417ed5106e04a373dabcf9e488ce5efdaebb73513cf56d065d1e65bd6df448e97110427e515beca64966c9f009ea9a651e588e',
        'd699b134a2d5a7d5163d12644ae64eb4b3e59d9c2102089ccc967d8b99924e40f50897b005a074b35d1a91721fd13357fa1a795845be9f44e503060953a9f139',
    ]),
    sourceSha256: 'aaf995887bebe10da052de37788fb1bb39dcc681e2b61c76c586ea3dd047a706',
    cacheSha256: '545bc1a3fc680db94dcc4f18c23d8080c79852122a6943daddccf1b20f5bf389',
    rulesSha256: '46db2e8d902d8b19883c0d07f05a1857a6ba84559f60856738a074b316cb2af7',
})]);

// Keep published tuples intact; a frontend revision reuses their fixed raw and signature pins.
const MANAGED_PROFILES = Object.freeze([...LEGACY_PROFILES, ...LEGACY_PROFILES.flatMap(profile => FRONTEND_PROFILES
    .filter(frontend => frontend.sourceSha256 === profile.sourceSha256 && (frontend.rulesSha256 !== profile.rulesSha256 || frontend.cacheSha256 !== profile.cacheSha256))
    .map(frontend => Object.freeze({ ...profile, ...frontend,
        id: profile.id + '-frontend-' + require('node:crypto').createHash('sha256').update(JSON.stringify(frontend)).digest('hex') })))]);

module.exports = { MANAGED_IDE_RELEASES, MANAGED_PROFILES, FRONTEND_PROFILES };
