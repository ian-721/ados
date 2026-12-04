# Synthetic fixtures

Record fixtures are constructed by `src/contracts/fixture-data.ts`. Browser parser inputs are in `browser-extension/fixtures/` and `test/fixtures/`.

`public-bindings.json` supplies synthetic input records and their derived bindings. Tests reconstruct the request, card, candidate and project digests. The records use fixture identities and contain no credentials, device secrets, signed tokens or real approvals.

`public-native-host-manifest.json` defines the fixed Windows installation fixture. Its path and registration requirements are documented in the [prototype README](../README.md#windows-and-live-provider-setup).
