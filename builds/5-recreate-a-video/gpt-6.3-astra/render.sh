#!/bin/bash
set -eu
node render.cjs 0-269 >cache/first.log 2>&1 & p1=$!
node render.cjs 270-539 >cache/second.log 2>&1 & p2=$!
wait "$p1"
wait "$p2"
