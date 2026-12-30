cd ~/work/salon; (setsid nohup node ../pack/AccelSMB-starter-pack/2-start.mjs ~/work/salon >> start.log 2>&1 & echo $! > pid)
for i in $(seq 60); do sleep 1; curl -sfo /dev/null localhost:3370/demo-salon && curl -sfo /dev/null localhost:3570/ && break; done; echo up $i
