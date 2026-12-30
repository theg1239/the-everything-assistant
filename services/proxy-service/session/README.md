# Session binary

Run `./build.sh /tmp/cli-top-build` with Go 1.25 or later. It checks out the pinned ACM-VIT/cli-top source, applies the five ordered patches, runs a loopback test and produces a Linux amd64 executable. Copy cli-top to ../binary and source.tar.gz here. The container ships 2.12.2+tea.session.2. BINARY_PATH also accepts the original one-run client.

The modifications dated 2026-12-30 fix assignment CSRF handling and add a private stdin protocol and read-only form discovery. The fourth is upstream pull request 344: leave types and night slip addresses come from the live form. The fifth sends VTOP one request at a time with a short pause between them, as a person would. They are licensed under GNU GPL version 3 like upstream. When distributing the binary, provide the complete patched source tree from the output, this script, patches, notice and LICENSE alongside it under the same terms. Keep upstream copyright and licence notices.

The first JSON line includes username, password, command and args. Subsequent lines include only command and args. Each reply uses the proxy envelope. The child owns JSESSIONID, SERVERID, CSRF and the authorized registration number in memory. No refresh on session expiry. The proxy may replay reads only. The idle limit is 90 seconds and the hard limit is five minutes.
