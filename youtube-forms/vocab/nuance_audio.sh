#!/bin/zsh
# English clips for the nuance quiz words that are not in the unit (run on the Mac): nuance_audio.sh IE/U14 IE/U15 ...
# Same voice and tool as the unit's own words (vocab-comics scripts/voice.py --hook), made in a scratch folder.
V=/Users/k/code/mec/vocab-comics; H=${0:A:h}
for u in $@; do d=$H/units/$u; id=${u/\//_}; [ -f $d/$id.nuance.json ] || { echo "$id: no nuance file"; continue; }
  t=$(mktemp -d); python3 - $d $id $t <<'P'
import json,os,re,sys
d,i,t=sys.argv[1:]; q=json.load(open(f'{d}/{i}.nuance.json'))['quiz']; need={}
src=[f for f in (f'{d}/{i}.json',f"/Users/k/code/mec/vocab-comics/output/{i.replace('_','/')}/{i}.json") if os.path.exists(f)][0]
own={w['word'] for w in json.load(open(src))['words']}   # the unit's own clips come with the import
for x in q:
    for w in (x['answer'],x['other']):
        f='audio/W_'+re.sub(r'\W+','_',w).strip('_')+'.mp3'
        if w not in own and not os.path.exists(f'{d}/{f}'): need[w]=f
json.dump({'ko':{'audio':need}},open(f'{t}/{i}.hook.json','w')); print(i,'to make:',list(need))
P
  (cd $V && .venv/bin/python -W ignore scripts/voice.py --hook $t) && mkdir -p $d/audio && cp -n $t/audio/*.mp3 $d/audio/ 2>/dev/null; rm -rf $t; done
