set windows-shell := ["powershell.exe", "-NoProfile", "-Command"]
set quiet
lin := env("LIN", "lin")

default:
    just --list

# Build the standalone exporter with Lin 0.11.1.
build:
    New-Item -ItemType Directory -Force build | Out-Null; & '{{lin}}' build . -o build/mini.exe; exit $LASTEXITCODE

test:
    & '{{lin}}' test .; exit $LASTEXITCODE

# Package prebuilt Godot and Lin artifacts. Output must be empty.
export $INPUT $OUTPUT $APPID="touristappid" $ORIENTATION="landscape": build
    & ./build/mini.exe export $env:INPUT $env:OUTPUT $env:APPID $env:ORIENTATION; exit $LASTEXITCODE
