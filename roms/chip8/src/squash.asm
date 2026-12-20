; SQUASH - original ArcadeOS game. W/S (or arrows) move paddle.
start:
  cls
  ld va, 12
  ld vb, 32
  ld vc, 10
  ld vd, 1
  ld ve, 1
  ld v5, 0
  ld v7, 2
  call draw_score
  call draw_walls
  ld i, paddle
  drw v7, va, 6
  ld i, ball
  drw vb, vc, 1
loop:
  ld v6, 2
  ld dt, v6
wait:
  ld v6, dt
  se v6, 0
  jp wait
  ld i, paddle
  drw v7, va, 6
  ld v6, 5
  sknp v6
  call up
  ld v6, 8
  sknp v6
  call down
  drw v7, va, 6
  ld i, ball
  drw vb, vc, 1
  add vb, vd
  add vc, ve
  sne vc, 1
  ld ve, 1
  sne vc, 30
  ld ve, 255
  sne vb, 62
  ld vd, 255
  sne vb, 3
  call paddle_check
  sne vb, 0
  jp miss
  ld i, ball
  drw vb, vc, 1
  jp loop
paddle_check:
  ld v6, vc
  sub v6, va
  se vf, 1
  ret
  ld v8, 6
  sub v6, v8
  se vf, 0
  ret
  ld vd, 1
  ld v6, 2
  ld st, v6
  call draw_score
  add v5, 1
  call draw_score
  ret
up:
  se va, 1
  add va, 255
  ret
down:
  se va, 25
  add va, 1
  ret
miss:
  ld v6, 20
  ld st, v6
  ld v6, 60
  ld dt, v6
mwait:
  ld v6, dt
  se v6, 0
  jp mwait
  jp start
draw_walls:
  ld i, hline
  ld v8, 0
  ld v9, 0
wl:
  drw v8, v9, 1
  ld v6, 31
  drw v8, v6, 1
  add v8, 8
  se v8, 64
  jp wl
  ld i, vline
  ld v8, 63
  ld v9, 0
  drw v8, v9, 8
  ld v9, 8
  drw v8, v9, 8
  ld v9, 16
  drw v8, v9, 8
  ld v9, 24
  drw v8, v9, 8
  ret
draw_score:
  ld i, bcd
  ld b, v5
  ld v2, [i]
  ld v8, 26
  ld v9, 3
  ld f, v1
  drw v8, v9, 5
  add v8, 6
  ld f, v2
  drw v8, v9, 5
  ret
paddle:
  db 0x80 0x80 0x80 0x80 0x80 0x80
ball:
  db 0x80
hline:
  db 0xFF
vline:
  db 0x80 0x80 0x80 0x80 0x80 0x80 0x80 0x80
bcd:
  db 0 0 0
