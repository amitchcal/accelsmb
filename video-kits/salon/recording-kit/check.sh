#!/bin/bash
# usage: check.sh video outprefix ; one picture per 4 s on sheets, plus silences over 2 s
v=$1; o=$2; rm -f $o-*.jpg
ffmpeg -v error -y -i $v -vf "fps=1/4,scale=480:-1,tile=5x6" -q:v 4 $o-%02d.jpg &
ffmpeg -hide_banner -i $v -vn -af silencedetect=noise=-45dB:d=2 -f null - 2>&1 | grep silence_ &
wait; ffprobe -v error -show_entries format=duration,size -of csv=p=0 $v; ffprobe -v error -show_entries stream=codec_name,width,height,duration -of csv=p=0 $v
