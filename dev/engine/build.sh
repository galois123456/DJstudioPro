#!/bin/sh
set -e
cd "$(dirname "$0")"
"${ZIG:-zig}" c++ -target wasm32-freestanding -std=c++17 -O3 -fno-exceptions -fno-rtti -fno-builtin -nostdlib -Wl,--no-entry -Wl,--export=deskSet -Wl,--export=deskRead -Wl,--export=liveClip -Wl,--export=liveEvent -Wl,--export=readLive -Wl,--export=attachFX -Wl,--export=padLoad -Wl,--export=setParts -Wl,--export=performance -Wl,--export=getPerf -Wl,--export=heap -Wl,--export=setup -Wl,--export=loadTrack -Wl,--export=eventDJ -Wl,--export=output -Wl,--export=readDJ -Wl,--export=render -Wl,--export=renderSources -Wl,--export=finishMix -Wl,--export-memory -Wl,--strip-all dj.cpp -o dj.wasm
