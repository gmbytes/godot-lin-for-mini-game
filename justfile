set windows-shell := ["cmd.exe", "/d", "/c"]
set quiet

export _LIN_TOOL := '"' + env("LIN", "lin") + '"'
lin := if os() == "windows" { "%_LIN_TOOL%" } else { quote(env("LIN", "lin")) }
mini := if os() == "windows" { 'bin\mini.exe' } else { './bin/mini' }

default:
    just --list

# Build the standalone exporter with Lin 0.16.0.
build:
    {{lin}} build . -o {{mini}}

test:
    {{lin}} test .

# Pass paths as data, including whitespace and command delimiters.
export $INPUT $OUTPUT $APPID="touristappid" $ORIENTATION="landscape": build
    {{mini}} export-env
