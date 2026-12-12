#!/bin/bash
# truck-render.sh <model>... : never saves the .blend
R="$HOME/model-showdown-2026-12-12"
for m in "$@"; do D="$R/renders/blender-truck/$m"; mkdir -p "$D/frames"; T=$(date +%s)
 /Applications/Blender.app/Contents/MacOS/Blender -b "$R/runs/$m/blender-truck/pickup_truck.blend" -P "$R/tools/truck-render.py" -- "$D/frames" > "$D/render.log" 2>&1
 n=$(ls "$D/frames" | grep -c png); echo "$m frames=$n seconds=$(( $(date +%s)-T ))"
 [ "$n" = 336 ] && ffmpeg -v error -y -framerate 24 -i "$D/frames/f_%04d.png" -c:v h264_videotoolbox -b:v 30M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart "$D/tmp.mp4" && mv "$D/tmp.mp4" "$D/out.mp4" && ffmpeg -v error -y -i "$D/out.mp4" -vf "fps=1,scale=480:-1,tile=4x4" -frames:v 1 "$D/sheet.png"
done
