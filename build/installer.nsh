; Noetic custom NSIS additions.
; electron-builder includes this file when `nsis.include` points at it.

; Pull in nsDialogs + LogicLib for the custom install screen.
!include nsDialogs.nsh
!include LogicLib.nsh

; ---------------------------------------------------------------------------
; Custom install screen, inserted after the install-directory page.
; electron-builder calls this macro from its generated template.
; ---------------------------------------------------------------------------
!ifndef BUILD_UNINSTALLER
!macro customPageAfterChangeDir
  Page custom NoeticInstallScreen NoeticInstallScreenLeave
!macroend
!endif

!ifndef BUILD_UNINSTALLER
Var NoeticScreenTitle
Var NoeticScreenBody
Var NoeticScreenPath

Function NoeticInstallScreen
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ; Title
  ${NSD_CreateLabel} 0 0 100% 16u "Install Noetic"
  Pop $NoeticScreenTitle
  CreateFont $1 "Segoe UI" 12 700
  SendMessage $NoeticScreenTitle ${WM_SETFONT} $1 1

  ; Body
  ${NSD_CreateLabel} 0 20u 100% 32u "Noetic turns your PDF textbooks into flashcards and practice questions.$\r$\nClick Install to add Noetic for your user account. No administrator rights are required."
  Pop $NoeticScreenBody

  ; Install location
  ${NSD_CreateGroupBox} 0 56u 100% 28u "Install location"
  Pop $2
  ${NSD_CreateText} 8u 68u -104u 12u "$INSTDIR"
  Pop $NoeticScreenPath
  ${NSD_CreateButton} -92u 68u 84u 12u "Browse..."
  Pop $3
  ${NSD_OnClick} $3 NoeticBrowse

  nsDialogs::Show
FunctionEnd

Function NoeticBrowse
  nsDialogs::SelectFolderDialog "Choose install folder" "$INSTDIR"
  Pop $0
  ${If} $0 != error
    SendMessage $NoeticScreenPath ${WM_SETTEXT} 0 "STR:$0"
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd

Function NoeticInstallScreenLeave
  ; Read back any manual edit of the install location.
  ${NSD_GetText} $NoeticScreenPath $0
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd
!endif
