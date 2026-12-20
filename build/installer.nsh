; New installations put the managed application in a child directory. Existing
; installations keep their registered path so upgrades never relocate or delete
; a user's existing folder.
!macro customInit
  ${If} $perUserInstallationFolder == ""
    ${GetFileName} "$INSTDIR" $0
    ${If} $0 != "Application"
      StrCpy $INSTDIR "$INSTDIR\Application"
    ${EndIf}
  ${EndIf}
!macroend

; Keep user data alongside the managed application directory. Never remove or
; replace it during an upgrade, and leave legacy installation layouts alone.
!macro customInstall
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 == "Application"
    ${GetParent} "$INSTDIR" $1
    CreateDirectory "$1\Data"
  ${EndIf}
!macroend

; The directory page can change INSTDIR after customInit. Normalise it before
; extraction; Abort skips this non-interactive page.
!macro customPageAfterChangeDir
  Page custom dtdtasksInstallDirectory
  Function dtdtasksInstallDirectory
    ${If} $perUserInstallationFolder == ""
      ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
      ${If} $0 == ""
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
      ${EndIf}
      ${GetFileName} "$INSTDIR" $0
      ${If} $0 != "Application"
        StrCpy $INSTDIR "$INSTDIR\Application"
      ${EndIf}
    ${EndIf}
    Abort
  FunctionEnd
!macroend
