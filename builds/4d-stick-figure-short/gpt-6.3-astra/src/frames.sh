#!/bin/sh
set -eu
workers=${JOBS:-5}
mkdir -p build/frames
i=0
pids=""
while [ "$i" -lt "$workers" ]; do
    node src/render.mjs build/frames "$i" 750 "$workers" &
    pids="$pids $!"
    i=$(( i+1 ))
done
for pid in $pids; do wait "$pid"; done
