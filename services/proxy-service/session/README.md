# cli-top session build

The proxy ships `2.12.2+tea.session.6` for Linux amd64. [ADR 0014](../../../docs/adr/0014-vtop-proxy.md) covers the design. Use the [proxy guide](../README.md) to run or deploy it.

## Build and install

Use Go 1.25 or later, Git and tar in this directory. The script checks out the pinned commit, applies patches 01 to 09, runs the loopback tests and builds the binary and source archive together.

```sh
out=$(mktemp -d)
./build.sh "$out"
cp "$out/cli-top" ../binary
cp "$out/source.tar.gz" .
```

## Test the shipped source

The archive already includes every patch. Extract it into an empty directory and run the offline tests there.

```sh
src=$(mktemp -d)
tar -xzf source.tar.gz -C "$src"
(cd "$src" && go test ./cmd ./helpers ./login -count=1 -run '^Test(Proxy|InvalidSessionInput|Pace|GetLoginPage|PerformLogin|SessionRequest)')
```

## Protocol

Start `binary proxy --session`. Wait for `cli-top-session-v1`. Write one JSON object per line to stdin. Send credentials only on the first line.

```json
{"username":"student","password":"demo","command":"marks","args":["--semester","list"]}
{"command":"marks","args":["--semester","1"]}
```

Each page opened writes a line such as `step {"page":"/vtop/init/page","ms":640,"status":200}`. Then each line gets one JSON reply. Use `error.kind` for failures, `error.field` and `error.options` for form inputs and `structured_data` for tables and choices. A step that VTOP redirects also has `to`. A session ends after 15 idle minutes. After a minute of rest the next command opens the home page first, and answers `session_expired` if VTOP has forgotten the login.

## Distribution

Our changes dated 2026-12-30 to 2027-01-02 cover assignment CSRF, sessions, form discovery, leave and night slip fields, request pacing, structured results, no calendar upload, reloading silent pages and a shorter sign in. They use GNU GPL version 3 like upstream. Distribute the matching complete source archive, build script, patches, this notice and LICENSE with the binary. Keep upstream copyright and licence notices.
