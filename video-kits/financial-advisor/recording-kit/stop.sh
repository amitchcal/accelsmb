for p in $(pgrep -f '^node ../pack/AccelSMB-starter-pack/2-start.mjs /root/work/fin2$'); do kill -TERM -$p; done
for i in $(seq 20); do sleep .5; pgrep -f '^(/opt/node22/bin/)?node .*fin2' >/dev/null || break; done
