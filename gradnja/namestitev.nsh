; Ob odstranitvi pobriše še zagon ob prijavi in povezave halo://
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Halo"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Halo"
    DeleteRegKey HKCU "Software\Classes\halo"
  ${endIf}
!macroend
