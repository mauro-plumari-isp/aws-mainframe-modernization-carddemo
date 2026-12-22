       IDENTIFICATION DIVISION.
       PROGRAM-ID.    VSAMTOOL.
      ******************************************************************
      * Helper to load ASCII LINE SEQUENTIAL datasets into GnuCOBOL
      * INDEXED files (VSAM KSDS equivalents) and dump them back out.
      * Usage: VSAMTOOL LOAD <NAME> | VSAMTOOL DUMP <NAME>
      ******************************************************************
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT TEXT-IN ASSIGN TO TEXTIN
                  ORGANIZATION IS LINE SEQUENTIAL
                  FILE STATUS IS WS-IN-STAT.
           SELECT TEXT-OUT ASSIGN TO TEXTOUT
                  ORGANIZATION IS LINE SEQUENTIAL
                  FILE STATUS IS WS-OUT-STAT.

           SELECT ACCT-IDX ASSIGN TO ACCTFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-ACCT-ID
                  FILE STATUS IS WS-IDX-STAT.

           SELECT CUST-IDX ASSIGN TO CUSTFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-CUST-ID
                  FILE STATUS IS WS-IDX-STAT.

           SELECT XREF-IDX ASSIGN TO XREFFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-XREF-CARD-NUM
                  ALTERNATE RECORD KEY IS FD-XREF-ACCT-ID
                  FILE STATUS IS WS-IDX-STAT.

           SELECT TCAT-IDX ASSIGN TO TCATBALF
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-TCAT-KEY
                  FILE STATUS IS WS-IDX-STAT.

           SELECT DISC-IDX ASSIGN TO DISCGRP
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-DISC-KEY
                  FILE STATUS IS WS-IDX-STAT.

           SELECT TYPE-IDX ASSIGN TO TRANTYPE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-TYPE-KEY
                  FILE STATUS IS WS-IDX-STAT.

           SELECT CATG-IDX ASSIGN TO TRANCATG
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-CATG-KEY
                  FILE STATUS IS WS-IDX-STAT.

           SELECT TRAN-IDX ASSIGN TO TRANFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-TRAN-ID
                  FILE STATUS IS WS-IDX-STAT.

           SELECT TRNX-IDX ASSIGN TO TRNXFILE
                  ORGANIZATION IS INDEXED
                  ACCESS MODE IS SEQUENTIAL
                  RECORD KEY IS FD-TRNX-KEY
                  FILE STATUS IS WS-IDX-STAT.

       DATA DIVISION.
       FILE SECTION.
       FD  TEXT-IN.
       01  FD-TEXT-IN              PIC X(500).
       FD  TEXT-OUT.
       01  FD-TEXT-OUT             PIC X(500).

       FD  ACCT-IDX.
       01  FD-ACCT-REC.
           05 FD-ACCT-ID           PIC 9(11).
           05 FD-ACCT-DATA         PIC X(289).

       FD  CUST-IDX.
       01  FD-CUST-REC.
           05 FD-CUST-ID           PIC X(09).
           05 FD-CUST-DATA         PIC X(491).

       FD  XREF-IDX.
       01  FD-XREF-REC.
           05 FD-XREF-CARD-NUM     PIC X(16).
           05 FD-XREF-CUST-NUM     PIC 9(09).
           05 FD-XREF-ACCT-ID      PIC 9(11).
           05 FD-XREF-FILLER       PIC X(14).

       FD  TCAT-IDX.
       01  FD-TCAT-REC.
           05 FD-TCAT-KEY          PIC X(17).
           05 FD-TCAT-DATA         PIC X(33).

       FD  DISC-IDX.
       01  FD-DISC-REC.
           05 FD-DISC-KEY          PIC X(16).
           05 FD-DISC-DATA         PIC X(34).

       FD  TYPE-IDX.
       01  FD-TYPE-REC.
           05 FD-TYPE-KEY          PIC X(02).
           05 FD-TYPE-DATA         PIC X(58).

       FD  CATG-IDX.
       01  FD-CATG-REC.
           05 FD-CATG-KEY          PIC X(06).
           05 FD-CATG-DATA         PIC X(54).

       FD  TRAN-IDX.
       01  FD-TRAN-REC.
           05 FD-TRAN-ID           PIC X(16).
           05 FD-TRAN-DATA         PIC X(334).

       FD  TRNX-IDX.
       01  FD-TRNX-REC.
           05 FD-TRNX-KEY          PIC X(32).
           05 FD-TRNX-DATA         PIC X(318).

       WORKING-STORAGE SECTION.
       01  WS-CMD                  PIC X(64).
       01  WS-OP                   PIC X(4).
       01  WS-TARGET               PIC X(16).
       01  WS-IN-STAT              PIC XX.
       01  WS-OUT-STAT             PIC XX.
       01  WS-IDX-STAT             PIC XX.
       01  WS-EOF                  PIC X VALUE 'N'.
       01  WS-CNT                  PIC 9(7) VALUE 0.

       PROCEDURE DIVISION.
           ACCEPT WS-CMD FROM COMMAND-LINE.
           UNSTRING WS-CMD DELIMITED BY ALL ' '
               INTO WS-OP WS-TARGET.

           IF WS-OP = 'LOAD'
               PERFORM DO-LOAD
           ELSE IF WS-OP = 'DUMP'
               PERFORM DO-DUMP
           ELSE
               DISPLAY 'INVALID OP: ' WS-OP
               STOP RUN RETURNING 1
           END-IF.
           STOP RUN.

       DO-LOAD.
           OPEN INPUT TEXT-IN.
           EVALUATE WS-TARGET
             WHEN 'ACCTFILE' OPEN OUTPUT ACCT-IDX
             WHEN 'CUSTFILE' OPEN OUTPUT CUST-IDX
             WHEN 'XREFFILE' OPEN OUTPUT XREF-IDX
             WHEN 'TCATBALF' OPEN OUTPUT TCAT-IDX
             WHEN 'DISCGRP'  OPEN OUTPUT DISC-IDX
             WHEN 'TRANTYPE' OPEN OUTPUT TYPE-IDX
             WHEN 'TRANCATG' OPEN OUTPUT CATG-IDX
             WHEN 'TRANFILE' OPEN OUTPUT TRAN-IDX
             WHEN 'TRNXFILE' OPEN OUTPUT TRNX-IDX
             WHEN OTHER
               DISPLAY 'UNKNOWN TARGET: ' WS-TARGET
               STOP RUN RETURNING 2
           END-EVALUATE.

           PERFORM UNTIL WS-EOF = 'Y'
               MOVE SPACES TO FD-TEXT-IN
               READ TEXT-IN
                   AT END MOVE 'Y' TO WS-EOF
                   NOT AT END
                       IF FD-TEXT-IN NOT = SPACES
                           ADD 1 TO WS-CNT
                           EVALUATE WS-TARGET
                             WHEN 'ACCTFILE'
                               MOVE FD-TEXT-IN(1:300) TO FD-ACCT-REC
                               WRITE FD-ACCT-REC
                             WHEN 'CUSTFILE'
                               MOVE FD-TEXT-IN(1:500) TO FD-CUST-REC
                               WRITE FD-CUST-REC
                             WHEN 'XREFFILE'
                               MOVE SPACES TO FD-XREF-REC
                               MOVE FD-TEXT-IN(1:50) TO FD-XREF-REC
                               WRITE FD-XREF-REC
                             WHEN 'TCATBALF'
                               MOVE FD-TEXT-IN(1:50) TO FD-TCAT-REC
                               WRITE FD-TCAT-REC
                             WHEN 'DISCGRP'
                               MOVE FD-TEXT-IN(1:50) TO FD-DISC-REC
                               WRITE FD-DISC-REC
                             WHEN 'TRANTYPE'
                               MOVE FD-TEXT-IN(1:60) TO FD-TYPE-REC
                               WRITE FD-TYPE-REC
                             WHEN 'TRANCATG'
                               MOVE FD-TEXT-IN(1:60) TO FD-CATG-REC
                               WRITE FD-CATG-REC
                             WHEN 'TRANFILE'
                               MOVE FD-TEXT-IN(1:350) TO FD-TRAN-REC
                               WRITE FD-TRAN-REC
                             WHEN 'TRNXFILE'
                               MOVE FD-TEXT-IN(1:350) TO FD-TRNX-REC
                               WRITE FD-TRNX-REC
                           END-EVALUATE
                           IF WS-IDX-STAT NOT = '00'
                               DISPLAY 'LOAD ERROR ' WS-TARGET
                                   ' STAT=' WS-IDX-STAT ' CNT=' WS-CNT
                               STOP RUN RETURNING 3
                           END-IF
                       END-IF
               END-READ
           END-PERFORM.

           CLOSE TEXT-IN.
           EVALUATE WS-TARGET
             WHEN 'ACCTFILE' CLOSE ACCT-IDX
             WHEN 'CUSTFILE' CLOSE CUST-IDX
             WHEN 'XREFFILE' CLOSE XREF-IDX
             WHEN 'TCATBALF' CLOSE TCAT-IDX
             WHEN 'DISCGRP'  CLOSE DISC-IDX
             WHEN 'TRANTYPE' CLOSE TYPE-IDX
             WHEN 'TRANCATG' CLOSE CATG-IDX
             WHEN 'TRANFILE' CLOSE TRAN-IDX
             WHEN 'TRNXFILE' CLOSE TRNX-IDX
           END-EVALUATE.
           DISPLAY 'LOADED ' WS-TARGET ': ' WS-CNT.

       DO-DUMP.
           OPEN OUTPUT TEXT-OUT.
           EVALUATE WS-TARGET
             WHEN 'ACCTFILE' OPEN INPUT ACCT-IDX
             WHEN 'TCATBALF' OPEN INPUT TCAT-IDX
             WHEN 'TRANFILE' OPEN INPUT TRAN-IDX
             WHEN OTHER
               DISPLAY 'UNSUPPORTED DUMP: ' WS-TARGET
               STOP RUN RETURNING 2
           END-EVALUATE.

           PERFORM UNTIL WS-EOF = 'Y'
               MOVE SPACES TO FD-TEXT-OUT
               EVALUATE WS-TARGET
                 WHEN 'ACCTFILE'
                   READ ACCT-IDX NEXT
                     AT END MOVE 'Y' TO WS-EOF
                     NOT AT END
                       MOVE FD-ACCT-REC TO FD-TEXT-OUT(1:300)
                       WRITE FD-TEXT-OUT
                       ADD 1 TO WS-CNT
                   END-READ
                 WHEN 'TCATBALF'
                   READ TCAT-IDX NEXT
                     AT END MOVE 'Y' TO WS-EOF
                     NOT AT END
                       MOVE FD-TCAT-REC TO FD-TEXT-OUT(1:50)
                       WRITE FD-TEXT-OUT
                       ADD 1 TO WS-CNT
                   END-READ
                 WHEN 'TRANFILE'
                   READ TRAN-IDX NEXT
                     AT END MOVE 'Y' TO WS-EOF
                     NOT AT END
                       MOVE FD-TRAN-REC TO FD-TEXT-OUT(1:350)
                       WRITE FD-TEXT-OUT
                       ADD 1 TO WS-CNT
                   END-READ
               END-EVALUATE
           END-PERFORM.

           CLOSE TEXT-OUT.
           EVALUATE WS-TARGET
             WHEN 'ACCTFILE' CLOSE ACCT-IDX
             WHEN 'TCATBALF' CLOSE TCAT-IDX
             WHEN 'TRANFILE' CLOSE TRAN-IDX
           END-EVALUATE.
           DISPLAY 'DUMPED ' WS-TARGET ': ' WS-CNT.
