#!/bin/zsh
# usage: sheet.sh <video> <start> <dur> <fps> <cols>x<rows> <tilew> <out.jpg>   (analysis / QA contact sheets)
ffmpeg -v error -ss $2 -t $3 -i $1 -vf "fps=$4,scale=$6:-1,drawtext=text='%{eif\:(t+$2)*100\:d}':x=6:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=$5" -frames:v 1 -y $7 2>&1 | grep -v Fontconfig
