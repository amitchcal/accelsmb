P=$(pgrep -f '^node ../pack/AccelSMB-starter-pack/2-start.mjs /root/work/salon$'); [ -n "$P" ] && kill -TERM $P
for i in $(seq 40); do sleep .5; curl -so /dev/null localhost:3370/ || break; done; sleep 1
