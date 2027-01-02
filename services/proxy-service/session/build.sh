#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
out=${1:?pass an empty output directory}
mkdir -p "$out"
out=$(cd "$out" && pwd)
git clone --no-checkout https://github.com/ACM-VIT/cli-top.git "$out/source"
cd "$out/source"
git checkout --detach 41738e96336c05c43a1f88b80a118190c6f5f465
for patch in "$here"/0[1-9]-*.patch; do
  git apply "$patch"
done
go test ./cmd ./helpers ./login -run '^Test(Proxy|InvalidSessionInput|Pace|GetLoginPage|PerformLogin|SessionRequest)' &
unit=$!
go test ./tests -run '^Test(AcademicFeaturesEndToEnd/exam_schedule|DownloadFeaturesEndToEnd)$'
wait $unit
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -buildvcs=false -trimpath -ldflags="-s -w -X cli-top/debug.Version=2.12.2+tea.session.6" -o "$out/cli-top" .
git add -N docs/PROXY.md helpers/pace*.go helpers/proxy_result.go cmd/session*.go features/proxy_form.go features/nightslip_control_test.go
git ls-files -z | tar -czf "$out/source.tar.gz" --null -T -
cp LICENSE "$out/LICENSE"
