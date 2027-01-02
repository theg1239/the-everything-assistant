# cli-top session build

The proxy ships `2.12.2+tea.session.5` for Linux amd64. [ADR 0014](../../../docs/adr/0014-vtop-proxy.md) covers the design. Use the [proxy guide](../README.md) to run or deploy it.

## Build and install

Use Go 1.25 or later, Git and tar in this directory. The script checks out the pinned commit, applies patches 01 to 08, runs the loopback tests and builds the binary and source archive together.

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
(cd "$src" && go test ./cmd ./helpers -count=1 -run '^Test(Proxy|InvalidSessionInput|Pace)')
```

## Protocol

Start `binary proxy --session`. Wait for `cli-top-session-v1`. Write one JSON object per line to stdin. Send credentials only on the first line.

```json
{"username":"student","password":"demo","command":"marks","args":["--semester","list"]}
{"command":"marks","args":["--semester","1"]}
```

Each page opened writes a line such as `step {"page":"/vtop/init/page","ms":640,"status":200}`. Then each line gets one JSON reply. Use `error.kind` for failures, `error.field` and `error.options` for form inputs and `structured_data` for tables and choices. Sessions end after 90 idle seconds or five minutes total.

## Distribution

Our changes dated 2026-12-30 to 2027-01-02 cover assignment CSRF, sessions, form discovery, leave and night slip fields, request pacing, structured results, no calendar upload and reloading silent pages. They use GNU GPL version 3 like upstream. Distribute the matching complete source archive, build script, patches, this notice and LICENSE with the binary. Keep upstream copyright and licence notices.
