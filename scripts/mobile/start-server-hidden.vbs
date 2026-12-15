' EduPro LMS serverini oynasiz (yashirin) ishga tushiradi.
' Windows Startup papkasiga nusxalansa, kompyuter yoqilib foydalanuvchi
' tizimga kirganda server avtomatik ishga tushadi.
'
' Qo'lda ishga tushirish: wscript.exe start-server-hidden.vbs
' To'xtatish: vazifalar menejeridan python.exe (runserver) ni yakunlang.

Dim fso, shell, here, script
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

here = fso.GetParentFolderName(WScript.ScriptFullName)
script = fso.BuildPath(here, "start-server.ps1")

shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & script & """", 0, False
