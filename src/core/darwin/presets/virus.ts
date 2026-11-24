import { protectLine } from './protect';

/**
 * Hard-shell Virus (after McIlroy's 15-cell killer). 15 words: it scans the arena and kills any other species
 * it finds, and never reproduces. With every cell protected, an enemy probe of the virus only hands control
 * to the virus, and a kill needs a probe of the victim's cell first, so it cannot be killed.
 */
export const virusSource = (protectedLimit: number): string => `.name Hard-shell Virus
${protectLine(15, protectedLimit)}

; On every start: learn my species number (probing my own cell never hands control away).
start: PROBE 0, me

; Move the scan on first, so a restart after losing control never probes the same cell again.
scan:  ADD #7, ptr
       MOV &ptr, res          ; res = where the scan points, as an address
       ADD ptr, res
       SLT res, #ARENA        ; past the end of the arena?
       SUB res, ptr           ; then start again at cell 0
       PROBE @ptr, res
       SEQ res, me            ; one of mine: leave it
       KILL @ptr              ; anyone else (a free cell is no-op)
       JMP scan

ptr:   DAT #0, 7
me:    DAT                    ; my species number; PROBE 0, me also writes the next two cells
res:   DAT
       DAT
       DAT
`;
