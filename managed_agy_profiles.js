'use strict';

// Trust anchors live in source. A generation manifest may select, never extend, them.
const MANAGED_PROFILES = Object.freeze([Object.freeze({
    id: 'darwin-arm64-1.5.0', version: '1.5.0', platform: 'darwin', arch: 'arm64',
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
})]);

module.exports = { MANAGED_PROFILES };
