; Inno Setup script: one setup file, no administrator rights, no questions that matter.
;   iscc /DAppDir=<built folder> /DAppVersion=1.0.0 /DOutDir=<where the setup goes> installer.iss
[Setup]
AppId={{7B0E6F0A-3C52-4B7E-9E55-2D1F6E1C8A41}
AppName=IELTS Prep
AppVersion={#AppVersion}
AppPublisher=Humbat Jamalov
AppPublisherURL=https://camalzadeh.github.io/ielts-prep/
DefaultDirName={localappdata}\Programs\IELTS Prep
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutDir}
OutputBaseFilename=IELTS-Prep-Setup
SetupIconFile={#AppDir}\launcher\ielts.ico
UninstallDisplayIcon={app}\launcher\ielts.ico
UninstallDisplayName=IELTS Prep
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
CloseApplications=no

[Tasks]
Name: desktopicon; Description: "Put an IELTS Prep icon on the desktop"

[InstallDelete]
; an update replaces the whole program (the learner's data is in another folder)
Type: filesandordirs; Name: "{app}\python"
Type: filesandordirs; Name: "{app}\backend"
Type: filesandordirs; Name: "{app}\frontend"
Type: filesandordirs; Name: "{app}\knowledge"
Type: filesandordirs; Name: "{app}\tools"

[Files]
Source: "{#AppDir}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\IELTS Prep"; Filename: "{app}\python\pythonw.exe"; Parameters: "-I ""{app}\launcher\launch.pyw"""; WorkingDir: "{app}"; IconFilename: "{app}\launcher\ielts.ico"
Name: "{autodesktop}\IELTS Prep"; Filename: "{app}\python\pythonw.exe"; Parameters: "-I ""{app}\launcher\launch.pyw"""; WorkingDir: "{app}"; IconFilename: "{app}\launcher\ielts.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\python\pythonw.exe"; Parameters: "-I ""{app}\launcher\launch.pyw"""; WorkingDir: "{app}"; Description: "Open IELTS Prep now"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{app}\python\pythonw.exe"; Parameters: "-I ""{app}\launcher\launch.pyw"" --stop"; WorkingDir: "{app}"; RunOnceId: "StopServer"

[UninstallDelete]
Type: filesandordirs; Name: "{app}"

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var Code: Integer;
begin
  Result := '';
  if FileExists(ExpandConstant('{app}\python\pythonw.exe')) then
    Exec(ExpandConstant('{app}\python\pythonw.exe'), '-I "' + ExpandConstant('{app}\launcher\launch.pyw') + '" --stop',
         ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, Code);
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
var Data: String;
begin
  Data := ExpandConstant('{localappdata}\IELTS Prep');
  if (Step = usPostUninstall) and DirExists(Data) and not UninstallSilent then
    if MsgBox('Delete your results, essays, recordings and downloaded tests too?' + #13#10 + #13#10 +
              'Choose No to keep them for the next time you install IELTS Prep.', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      DelTree(Data, True, True, True);
end;
