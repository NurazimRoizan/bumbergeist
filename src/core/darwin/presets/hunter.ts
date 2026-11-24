import { protectLine } from './protect';

/**
 * Adaptive Hunter (after Morris's 44-cell winner). When the scan finds a free space, the individual that starts
 * at its top is "some other, unknown individual": the hunter pokes `inc` cells into it. A kill keeps `inc`;
 * losing control during the poke (the poke hit a protected cell) changes `inc` the next time the hunter runs.
 * Copies are made before the poke and carry the current `inc`, so each line of descent adapts on its own.
 */
export const hunterSource = (protectedLimit: number): string => `.name Adaptive Hunter
${protectLine(12, protectedLimit)}

; On every start: learn my species number, and adapt if the last poke lost control.
start: PROBE 0, me
       JZ scan, flag          ; the last poke came back: keep the distance
       MOV #0, flag
       ADD #2, inc            ; it did not: try another distance (1, 3, 5, ... 23, then 1 again)
       SLT inc, #24
       MOV #1, inc

scan:  ADD #7, ptr
       MOV &ptr, res
       ADD ptr, res
       SLT res, #ARENA
       SUB res, ptr
       SLT #-1, res
       SUB res, ptr
       PROBE @ptr, res
       JZ free, res
       SEQ res, me
       KILL @ptr
       JMP scan

; A free cell. First, copy myself into it if there is room.
free:  MOV res2, q
       SUB res1, q
       ADD #1, q
       SLT #SIZE-1, q
       JMP poke
       CLAIM @res1
       MOV res1, dst
       ADD &res1, dst
       SUB &dst, dst
       MOV &start, src
       SUB &src, src
       MOV #SIZE, cnt
copy:  MOV @src, @dst
       ADD #1, src
       ADD #1, dst
       DJN copy, cnt

; Then poke inc cells into whoever starts at the top of the free space.
poke:  MOV res2, q            ; q = top + inc, as an address
       ADD &res2, q
       ADD inc, q
       SLT q, #ARENA
       JMP scan
       MOV q, pk
       SUB &pk, pk
       MOV #1, flag           ; if this probe loses control, the flag is still set next time
       PROBE @pk, res
       MOV #0, flag
       SEQ res, me
       KILL @pk
       JMP scan

ptr:   DAT #0, 4
me:    DAT                    ; PROBE 0, me also writes the next two cells
res:   DAT
res1:  DAT
res2:  DAT
q:     DAT                    ; also used as src
src:   DAT
dst:   DAT                    ; also used as pk
pk:    DAT
cnt:   DAT
inc:   DAT #0, 3
flag:  DAT
`;
