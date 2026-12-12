#!/bin/bash
exec /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P k3.py -- "$@"
