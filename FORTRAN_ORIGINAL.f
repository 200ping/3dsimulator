PROGRAM MONTE_CARLO
      CHARACTER*2 EL, FN(3)
      CHARACTER*6 FNAME
      EQUIVALENCE (FN,FNAME)
      INTEGER NSCH,IC,NM,NI(13),NR,K,J,EI,NN,NMI
      REAL PI,AL,CA,SA,C1,C2,C3,CT,ST,SING,UX,CJ,OZ,AG,RH,RW,AK,DX,A1
      REAL ETA,Z,FW,RE,S,RAND,EION(13),SK(14),MR(14),SN(200)
      REAL WQ(200),E(300),SP(360),CP(360),EO,EM,EZ,EQ,BE
      REAL WF(104,40),SIGMA(200,14),CM(14,1000)
      
      COMMON/ONE/OZI,NSCH,NI,AG,RH,EION,SK,MR,CM,EL
      COMMON/TWO/WF
      COMMON/PHI/CP,SP
      
      DATA CJ/2.06349206/, IC/0/, NM1/100/
      DATA FN(2)/'.O'/, FN(3)/'UT'/
      
      PI=ATAN(1.)*4.
      
      WRITE(*,*) 'WHICH ELEMENT?'
      READ(*,555) EL
  555 FORMAT(A2)
      WRITE(*,*) 'PRIMARY ENERGY?'
      READ(*,*) EO
      WRITE(*,*) 'MINIMUM ENERGY?'
      READ(*,*) EM
      WRITE(*,*) 'NUMBER OF ELECTRON TRAJECTORIES?'
      READ(*,*) NN
      WRITE(*,*) 'ANGLE OF INCIDENCE?'
      READ(*,*) ALI
      
      OZ = FLOAT(OZI)
      AL = FLOAT(ALI)
      SA = SIN(PI*AL/180.)
      CA = COS(PI*AL/180.)
      
      DO 2 I=1,360
        PH=PI*I/180.
        SP(I)=SIN(PH)
    2   CP(I)=COS(PH)
    
      FN(1)=EL
      OPEN(6, FILE=FNAME, STATUS='NEW')
      WRITE(6,6000) EL
 6000 FORMAT(1X, A2)
 
      CALL PROC1
      CALL PROC2
      
C --- 3.4 Calculation of Bethe-loss formula ---
    9 NM=0
      IC=IC+1
      AK=.078585/AG
      DX=RW/60.
      A1=AK*DX
      E(1)=EO
      
      DO 3 J=1,500
        EZ=E(J)
        BE=0.
        SIGMA(J,14)=0.
        SING=0.
        DO 4 L=1,NSCH
          UX=EZ/EION(L)
          SIGMA(J,L)=0.
          IF(UX.LT.1.) GOTO 4
          BE=BE+NI(L)*ALOG(EZ/EION(L))
          IF(UX.LT.1.1 .OR. UX.GT.20.) GOTO 4
          JU=INT((UX-1.1)*CJ)+1
          IF(JU.EQ.40) THEN
            JO=JU
            REL=0.
          ELSE
            JO=JU+1
            REL=(UX-WF(103,JU))/(WF(103,JO)-WF(103,JU))
          ENDIF
          SIGMA(J,L)=(WF(101,JU)+(WF(101,JO)-WF(101,JU))*REL)*NI(L)
          SIGMA(J,14)=SIGMA(J,14)+SIGMA(J,L)
          SING=SING+(WF(102,JU)+(WF(102,JO)-WF(102,JU))*REL)*NI(L)
    4   CONTINUE
        BE=BE-SING/2.
        E(J+1)=EZ-A1*BE/EZ
        IF(E(J+1).LT.EM) GOTO 7
    3 CONTINUE
    7 NM=J
      IF(IC.EQ.2) GOTO 6
      DX=DX*FLOAT(NM)/FLOAT(NM1)
      GOTO 9
      
    6 WRITE(*,*) 'BETHE CLOSED'
    
C --- 3.5 Interpolation ---
      SE=SIN(PI/36.)**2
      A1=AK*OZ*OZ
      DO 8 J=1,NM
        EZ=E(J)
        IF(SIGMA(J,14).LE.0.) GOTO 46
        DO 45 K=1,NSCH
   45   SIGMA(J,K)=SIGMA(J,K)/SIGMA(J,14)
        SIGMA(J,14)=SIGMA(J,14)/(AG*EZ*EZ)
   46   EQ=EZ
        IF(EZ.GT.10.) THEN
          EO_IDX=EZ/10.+9.
        ELSE
          EO_IDX=EZ
        ENDIF
        K=INT(EO_IDX)
        IF(K.LT.1) K=1
        IF(K.GE.14) K=13
        WQ(J)=MR(K)+(MR(K+1)-MR(K))*(EO_IDX-K)
        SN(J)=SK(K)+(SK(K+1)-SK(K))*(EO_IDX-K)
        WQ(J)=A1*WQ(J)*(1./SE-1.)/(8.*EZ*EZ)
    8 CONTINUE
      WRITE(*,*) 'END OF INTERPOLATION'
      
C --- 3.6 Calculation of electron trajectories ---
      NR=0
      DO 102 I=1,NN
        C1=SA
        C2=0.
        C3=CA
        Z=0.
        S=0.
        DO 20 K=1,200
          FW=-LOG(RND(10))/(WQ(J)+SIGMA(J,14))
          S=S+FW/DX
          Z=Z+FW*C3/2.
          J=INT(S+0.5)+1
          IF(Z.LE.0.) GOTO 95
          IF(J.GT.NM) GOTO 590
          
          CT=1.-FW*SN(J)
          ST=SQRT(1.-CT*CT)
          CALL ANGLE(C1,C2,C3,CT,ST)
          Z=Z+FW*C3/2.
          IF(Z.LE.0.) GOTO 95
          
          RAND= (WQ(J)+SIGMA(J,14))*RND(10)
          IF(RAND.GT.WQ(J)) GOTO 4000
          
C --- Elastic Scattering ---
          EZ=E(J)
          IF(EZ.GT.10.) THEN
            E_TMP=EZ/10.+9.
          ELSE
            E_TMP=EZ
          ENDIF
          EI=INT(E_TMP)
          IF(EI.LT.1) EI=1
          IF(EI.GE.14) EI=13
          L=INT(RND(10)*999.9999)+1
          CT=CM(EI,L)+(CM(EI+1,L)-CM(EI,L))*(E_TMP-EI)
          ST=SQRT(1.-CT*CT)
          CALL ANGLE(C1,C2,C3,CT,ST)
          GOTO 20

C --- 3.6 Inelastic Scattering (Label 4000) ---
 4000     RSIG=0.
          RAND=RND(10)
          DO 4010 K1=1,NSCH
            RSIG=RSIG+SIGMA(J,K1)
            IF(RSIG.GE.RAND) GOTO 4020
 4010     CONTINUE
 4020     UX=E(J)/EION(K1)
          JU=INT((UX-1.1)*CJ)+1
          IF(JU.GE.40) THEN
            JO=40
            REL=0.
          ELSE
            JO=JU+1
            REL=(UX-WF(103,JU))/(WF(103,JO)-WF(103,JU))
          ENDIF
          IZ=INT(RND(10)*100.)+1
          W=WF(IZ,JU)+REL*(WF(IZ,JO)-WF(IZ,JU))
          ST=SQRT(W)
          CT=SQRT(1.-W)
          CALL ANGLE(C1,C2,C3,CT,ST)
          E1=E(J)*(1.-W)
          E2=W*E(J)-EION(K1)
          EG=MAX(E1,E2)
          DO 4040 J1=J,NM
            IF(EG.GT.E(J1)) GOTO 4050
 4040     CONTINUE
 4050     J=J1
          S=FLOAT(J)
   20   CONTINUE
   
C --- 3.7 Archard model (Label 590/600) ---
  590   EZ=E(NM)
  600   RE=20.*(EZ**1.66)/3.
        FW=40.*RE/(OZ*7.)
        Z=Z+FW*C3
        IF(Z.LE.0.) GOTO 95
        CT=2.*RND(10)-1.
        ST=SQRT(1.-CT*CT)
        CALL ANGLE(C1,C2,C3,CT,ST)
        FW=RE-FW
        Z=Z+FW*C3
        IF(Z.LE.0.) GOTO 95
        GOTO 102
        
   95   NR=NR+1
  102 CONTINUE
  
      ETA=FLOAT(100*NR)/FLOAT(NN)
      WRITE(*,*) EO, EM, AL, RW, NN, ETA
      CLOSE(6)
      STOP
      END

SUBROUTINE PROC1
      CHARACTER*2 EL, FN(3)
      CHARACTER*6 FNAME
      INTEGER NSCH,NI(13),OZI
      REAL AG,RH,PI,AR,D1,D2,S,C,XSM,THETA
      REAL SR(35),SM(35),M(14,47),SK(14),MR(14),CM(14,1000),EION(13)
      EQUIVALENCE (FN,FNAME)
      COMMON/ONE/ OZI,NSCH,NI,AG,RH,EION,SK,MR,CM,EL
      
      DATA FN(2)/'.D'/, FN(3)/'AT'/
      FN(1)=EL
      OPEN(5, FILE=FNAME)
      PI=ATAN(1.)*4.
      
      READ(5,*) OZI, AG, RH, EL
      READ(5,51) EION
   51 FORMAT(13F6.3)
      READ(5,53) NI, NSCH
      READ(5,53) NI, NSCH
   53 FORMAT(14I3)
   
      DO 100 L=1,14
        READ(5,52) (M(L,I), I=1,47)
   52   FORMAT(5(7(F7.2,2X),/),6(2X,F7.4),/6(2X,F7.4))
        
C --- Lewis formula integration ---
        S=0.
        N=0.
  142   N=N+1
        AR=N*PI/180.
        C=(1.-COS(AR))*SIN(AR)*M(L,N+36)
        S=S+4.*C
        N=N+1
        AR=N*PI/180.
        C=(1.-COS(AR))*SIN(AR)*M(L,N+36)
        S=S+2.*C
        IF(N.LT.10) GOTO 142
        SK(L)=(S-C)*2.*PI*PI*60.23/(360.*AG)
        
C --- Mott/Rutherford integration ---
        SR(1)=0.
        SM(1)=0.
        D1=1./(SIN(PI/36.)**2)
        DO 21 I=2,35
          AR=FLOAT(I)*5. + 5.
          D2=1./(SIN(PI*AR/360.)**2)
          SR(I)=SR(I-1)+D1-D2
          SM(I)=SM(I-1)+(M(L,I-1)+M(L,I))*(D1-D2)/200.
   21     D1=D2
        MR(L)=SM(35)/SR(35)
        
        DO 30 I=2,35
          SR(I)=SR(I)/SR(35)
   30     SM(I)=SM(I)/SM(35)
          
        CM(L,1)=0.985
        CM(L,1000)=-1.
        DX=1./999.
        DO 50 I=2,999
          XSM=(I-1)*DX
          DO 41 J=1,35
            IF(SM(J).LE.XSM) GOTO 41
            THETA=J*5. + 5.*(XSM-SM(J-1))/(SM(J)-SM(J-1))
            CM(L,I)=COS(THETA*PI/180.)
            GOTO 50
   41     CONTINUE
   50   CONTINUE
  100 CONTINUE
      CLOSE(5)
      RETURN
      END

SUBROUTINE PROC2
      REAL U,DELTAU,W,DELTAW,R(100,40),WF(104,40),GU1,GU2,GGU1,GGU2,REL,RX,C01
      COMMON/TWO/WF
      DATA C01/0.039239/
      
      G(U,W)=((U/(U+1.))**1.5)*((1.-W)**(1./(1.+U*W)))*
     & (U*W-W+4.*ALOG(2.7+SQRT(U-U*W))/3.)/W/W/W/U
     
      U=1.1
      DELTAU=(20.-1.1)/39.
      DO 75 J=1,40
        WF(103,J)=U
        W=1.1/U
        DELTAW=(1.-1.1/U)/99.
        R(1,J)=0.
        WF(102,J)=0.
        GU2=G(U,W)
        GGU2=GU2*W
        DO 71 I=2,100
          W=W+DELTAW
          GU1=GU2
          IF(W.GT.1.) THEN
            GU2=0.
          ELSE
            GU2=G(U,W)
          ENDIF
          R(I,J)=R(I-1,J)+(GU2+GU1)*DELTAW/2.
          GGU1=GGU2
          GGU2=GU2*W
   71     WF(102,J)=WF(102,J)+(GGU2+GGU1)*DELTAW/2.
          
        WF(101,J)=R(100,J)*C01
        R(100,J)=R(100,J) ! Normalization point
        DO 72 I=2,100
   72     R(I,J)=R(I,J)/R(100,J)
   
        DO 74 I=1,100
          RX=FLOAT(I)/100.
          DO 73 K=1,100
            IF(R(K,J).LT.RX) GOTO 73
            REL=(RX-R(K-1,J))/(R(K,J)-R(K-1,J))
            WF(I,J)=1.1/U+(K-2)*DELTAW+REL*DELTAW
            GOTO 74
   73     CONTINUE
   74   CONTINUE
        U=U+DELTAU
   75 CONTINUE
      WRITE(*,*) 'PROC2 ENDED'
      RETURN
      END

SUBROUTINE ANGLE(C1,C2,C3,CT,ST)
      REAL C1,C2,C3,CT,ST,WS,AX,AY,BY,CY,CX,SC,SS,CP(360),SP(360)
      INTEGER PH
      COMMON/PHI/CP,SP
      
      PH=INT(RND(10)*360.)+1
      SC=CP(PH)*ST
      SS=SP(PH)*ST
      WS=SQRT(C1*C1+C3*C3)
      IF(WS.LT.1.E-6) THEN
C       Case for C1=0, C3=0 (vertical movement)
        C1=ST*CP(PH)
        C2=ST*SP(PH)
        C3=CT*SIGN(1.0, C3)
      ELSE
        CX=-C1/WS
        AX=C3/WS
        AY=C2*CX
        BY=C3*AX-CX*C1
        CY=-AX*C2
        C1_NEW=AX*SC+AY*SS+C1*CT
        C2_NEW=BY*SS+C2*CT
        C3_NEW=CX*SC+CY*SS+C3*CT
        C1=C1_NEW
        C2=C2_NEW
        C3=C3_NEW
      ENDIF
      RETURN
      END

      FUNCTION RND(IDUM)
      REAL RANDOM
      DATA RANDOM/0.5/
      RANDOM = DMOD(RANDOM*41475557.D0, 1.D0)
      RND = SNGL(RANDOM)
      RETURN
      END
