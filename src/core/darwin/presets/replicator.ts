import { protectLine } from './protect';

/**
 * Replicator: loops through memory and does all three jobs (look, kill, copy). It is also the player's
 * starting template, so it is written to be read.
 */
export const replicatorSource = (protectedLimit: number): string => `.name Replicator
${protectLine(6, protectedLimit)}

; On every start: learn my species number.
start: PROBE 0, me

; Move the scan on, and keep it inside the arena (the arena does not wrap).
scan:  ADD #5, ptr
       MOV &ptr, res          ; res = the address the scan points at
       ADD ptr, res
       SLT res, #ARENA        ; past the end?
       SUB res, ptr           ;   then go back to cell 0
       SLT #-1, res           ; below cell 0 (a copy can inherit a pointer like that)?
       SUB res, ptr           ;   then go to cell 0

; Look.
       PROBE @ptr, res
       JZ free, res           ; a free cell
       SEQ res, me            ; one of mine: leave it
       KILL @ptr              ; anyone else: kill
       JMP scan

; A free cell: is the free space around it big enough for a copy?
free:  MOV res2, len          ; len = top - bot
       SUB res1, len
       ADD #1, len
       SLT #SIZE-1, len       ; big enough? then skip the next line
       JMP scan

; Claim the start of the free space and copy myself into it, word by word.
       CLAIM @res1
       MOV res1, dst          ; dst points at the claimed block
       ADD &res1, dst
       SUB &dst, dst
       MOV &start, src        ; src points at my first word
       SUB &src, src
       MOV #SIZE, cnt
copy:  MOV @src, @dst
       ADD #1, src
       ADD #1, dst
       DJN copy, cnt
       JMP scan

ptr:   DAT #0, 3
me:    DAT                    ; my species number; PROBE 0, me also writes the next two cells
res:   DAT                    ; what PROBE found: species number,
res1:  DAT                    ;   start of the free space (bot),
res2:  DAT                    ;   end of the free space (top)
len:   DAT
src:   DAT
dst:   DAT
cnt:   DAT
`;
