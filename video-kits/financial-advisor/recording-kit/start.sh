cd ~/work/fin2; (setsid nohup node ../pack/AccelSMB-starter-pack/2-start.mjs ~/work/fin2 >> start.log 2>&1 &)
for i in $(seq 60); do sleep 1; curl -sfo /dev/null localhost:3360/sample-money-desk && curl -sfo /dev/null localhost:3560/ && break; done; echo up $i
