#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
out=${1:?pass an empty output directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
git clone --no-checkout https://github.com/ACM-VIT/cli-top.git "$out/source"
cd "$out/source"
git checkout --detach 41738e96336c05c43a1f88b80a118190c6f5f465
git apply "$here/cli-top.patch"
go test ./cmd -run '^TestProxySession$'
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o "$out/cli-top" .
cp LICENSE "$out/LICENSE"
