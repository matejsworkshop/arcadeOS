; METEOR DODGE - original ArcadeOS game. A/D (or arrows) move ship.
start:
  cls
  ld va, 24
  ld v5, 0
  ld vd, 4
  ld v7, 27
  call new_rock
  ld i, player
  drw va, v7, 4
  call draw_score
  ld i, rock
  drw vb, vc, 4
loop:
  ld dt, vd
wait:
  ld v6, dt
  se v6, 0
  jp wait
  ld i, player
  drw va, v7, 4
  ld v6, 7
  skp v6
  jp nl
  se va, 0
  add va, 254
nl:
  ld v6, 9
  skp v6
  jp nr
  se va, 48
  add va, 2
nr:
  drw va, v7, 4
  se vf, 0
  jp gameover
  ld i, rock
  drw vb, vc, 4
  add vc, 1
  sne vc, 29
  call scored
  ld i, rock
  drw vb, vc, 4
  se vf, 0
  jp gameover
  jp loop
scored:
  call draw_score
  add v5, 1
  call draw_score
  ld v6, 1
  ld st, v6
  sne v5, 5
  ld vd, 3
  sne v5, 15
  ld vd, 2
  sne v5, 30
  ld vd, 1
new_rock:
  rnd vb, 0x2F
  ld vc, 0
  ret
gameover:
  ld v6, 30
  ld st, v6
  ld v6, 60
  ld dt, v6
gw:
  ld v6, dt
  se v6, 0
  jp gw
  ld v6, k
  jp start
draw_score:
  ld i, bcd
  ld b, v5
  ld v2, [i]
  ld v8, 54
  ld v9, 1
  ld f, v1
  drw v8, v9, 5
  add v8, 5
  ld f, v2
  drw v8, v9, 5
  ret
player:
  db 0x18 0x3C 0x7E 0xDB
rock:
  db 0x3C 0x7E 0xFE 0x7C
bcd:
  db 0 0 0
