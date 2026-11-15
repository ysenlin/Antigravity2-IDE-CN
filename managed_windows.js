'use strict';

// Serialized with the runtime: keep the Windows trust policy in this one factory.
function createWindowsSecurity(requireFn) {
    const cp = requireFn('node:child_process'), fs = requireFn('node:fs'), path = requireFn('node:path'), crypto = requireFn('node:crypto');
    const system = process.env.SystemRoot || 'C:\\Windows';
    const executable = name => path.join(system, 'System32', name);
    function failed(action, detail) { return Object.assign(new Error(`Windows managed ${action} failed: ${detail}`), { code: action === 'validate' ? 'managed-windows-permissions' : 'windows-security-failed' }); }
    function runFile(binary, args, input, action) {
        const result = cp.spawnSync(binary, args, { input, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
        if (result.error || result.status !== 0) throw failed(action, (result.stderr || result.error?.message || result.stdout || 'system query failed').trim());
        return result.stdout.trim();
    }
    function runFileAsync(binary, args, input, action) {
        return new Promise((resolve, reject) => {
            const child = cp.execFile(binary, args, { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
                if (error) reject(failed(action, (stderr || error.message).trim())); else resolve(stdout.trim());
            });
            child.stdin.on('error', () => {}); child.stdin.end(input || '');
        });
    }
    function parse(action, output) { try { return JSON.parse(output); } catch { throw failed(action, 'unknown system response'); } }
    function currentSid(output) {
        const values = output.match(/S-1-\d+(?:-\d+)+/g);
        if (!values || values.length !== 1) throw failed('protect', 'current SID is unknown');
        return values[0];
    }
    let userSid, userSidPending;
    function sidSync() { return userSid || (userSid = currentSid(runFile(executable('whoami.exe'), ['/user', '/fo', 'csv', '/nh'], '', 'protect'))); }
    async function sidAsync() {
        if (!userSid) {
            if (!userSidPending) userSidPending = runFileAsync(executable('whoami.exe'), ['/user', '/fo', 'csv', '/nh'], '', 'protect').then(output => userSid = currentSid(output));
            await userSidPending;
        }
        return userSid;
    }
    function protectArgs(target, directory, sid) {
        const inherit = directory ? '(OI)(CI)' : '';
        return [target, '/inheritance:r', '/grant:r', ...[sid, 'S-1-5-18', 'S-1-5-32-544'].map(id => `*${id}:${inherit}F`), '/q'];
    }
    function localPath(target) {
        if (!/^[A-Za-z]:\\/.test(target) || target.slice(3).includes(':') || /[. ](?:\\|$)/.test(target)) throw failed('validate', 'noncanonical-windows-path');
        for (let p = path.resolve(target); ; p = path.dirname(p)) {
            try { if (fs.lstatSync(p).isSymbolicLink()) throw failed('validate', 'linked-path'); }
            catch (error) { if (error.code !== 'ENOENT') throw error; }
            if (p === path.dirname(p)) break;
        }
        return target;
    }
    function protect(target, directory = false) {
        localPath(target); runFile(executable('icacls.exe'), protectArgs(target, directory, sidSync()), '', 'protect');
    }
    async function protectAsync(target, directory) {
        localPath(target); await runFileAsync(executable('icacls.exe'), protectArgs(target, directory, await sidAsync()), '', 'protect');
    }
    const queryScript = String.raw`
try {
 var lines=WScript.StdIn.ReadAll().split('\n'), action=lines.shift(), pid=lines.shift();
 var svc=GetObject('winmgmts:{impersonationLevel=impersonate}!\\\\.\\root\\cimv2');
 var owner=svc.Get('Win32_Process.Handle="'+pid+'"').ExecMethod_('GetOwnerSid');
 if(owner.ReturnValue!==0||!owner.Sid)throw Error('owner-query');
 var sid=owner.Sid, fso=new ActiveXObject('Scripting.FileSystemObject');
 function noReparse(target, missing) {
  if(!/^[A-Za-z]:\\/.test(target)||target.substring(3).indexOf(':')>=0||/[. ](\\|$)/.test(target))throw Error('noncanonical-windows-path');
  var current=target;
  while(current) {
   var item=fso.FolderExists(current)?fso.GetFolder(current):fso.FileExists(current)?fso.GetFile(current):null;
   if(!item&&!missing)throw Error('missing-path');
   if(item&&(item.Attributes&1024)!==0)throw Error('linked-path');
   var parent=fso.GetParentFolderName(current);if(parent===current)break;current=parent;
  }
 }
 function setting(target) {return svc.Get('Win32_LogicalFileSecuritySetting.Path="'+target.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"')}
 function descriptor(target) {var r=setting(target).ExecMethod_('GetSecurityDescriptor');if(r.ReturnValue!==0||!r.Descriptor)throw Error('acl-query');return r.Descriptor}
 function quote(value){return '"'+value.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r/g,'\\r').replace(/\n/g,'\\n').replace(/[\u0080-\uffff]/g,function(c){return '\\u'+('0000'+c.charCodeAt(0).toString(16)).slice(-4)})+'"'}
 if(action==='processes') {
  var clauses=[];for(var n=0;n<lines.length;n++){var name=decodeURIComponent(lines[n]);if(!/^[A-Za-z0-9_. -]+\.exe$/.test(name))throw Error('invalid-process-name');clauses.push('Name="'+name+'"')}
  if(!clauses.length||clauses.length>16)throw Error('invalid-process-names');
  var rows=[],processes=new Enumerator(svc.ExecQuery('SELECT ProcessId,ParentProcessId,Name,ExecutablePath,CreationDate FROM Win32_Process WHERE '+clauses.join(' OR ')));
  for(;!processes.atEnd();processes.moveNext()) {var p=processes.item();rows.push('{"pid":'+p.ProcessId+',"ppid":'+p.ParentProcessId+',"name":'+quote(String(p.Name||''))+',"path":'+quote(String(p.ExecutablePath||''))+',"created":'+quote(String(p.CreationDate||''))+'}')}
  WScript.Echo('['+rows.join(',')+']');
 } else if(action==='validate'||action==='noReparse') {
  for(var i=0;i<lines.length;i++) {
   if(!lines[i])continue;
   var fields=lines[i].split('|'),target=decodeURIComponent(fields[2]),directory=fields[1]==='d';noReparse(target,action==='noReparse');
   if(action==='noReparse')continue;
   if(directory!==fso.FolderExists(target))throw Error('invalid-file-kind');
   if(fields[0]==='1'||fields[0]==='2') {
    var d=descriptor(target);if((d.ControlFlags&4)===0||d.DACL===null)throw Error('private-null-dacl');
    if(fields[0]==='2') {
     var systemAces=new VBArray(d.DACL).toArray();for(var k=0;k<systemAces.length;k++){var rule=systemAces[k],id=rule.Trustee.SIDString;if(rule.AceType!==0&&rule.AceType!==1)throw Error('unsupported-ace');if(rule.AceType===0&&(rule.AceFlags&8)===0&&(rule.AccessMask&0x500d0156)!==0&&id!=='S-1-5-18'&&id!=='S-1-5-32-544'&&id!=='S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464')throw Error('system-path-writable')}continue;
    }
    if(d.Owner.SIDString!==sid)throw Error('private-owner');
    var aces=new VBArray(d.DACL).toArray();if(!aces.length)throw Error('private-null-dacl');
    for(var a=0;a<aces.length;a++) {
     var ace=aces[a],trustee=ace.Trustee.SIDString;
     if(ace.AceType!==0&&ace.AceType!==1)throw Error('unsupported-ace');
     if(ace.AceType===0&&ace.AccessMask!==0&&trustee!==sid&&trustee!=='S-1-5-18'&&trustee!=='S-1-5-32-544')throw Error('private-access');
    }
   }
  }
  WScript.Echo('true');
 } else throw Error('unknown-action');
}catch(error){WScript.StdErr.WriteLine(String(error.message));WScript.Quit(1)}
`;
    let directory, queryPath, pendingQuery, nativePath;
    function createDirectory() { return fs.realpathSync(fs.mkdtempSync(path.join(requireFn('node:os').tmpdir(), 'ag-windows-security-'))); }
    function publishHelper(target) {
        const query = path.join(target, 'query.js'); fs.writeFileSync(query, queryScript, { flag: 'wx' });
        directory = target; queryPath = query;
        if (!createWindowsSecurity.cleanupDirectories) {
            const directories = new Set(); Object.defineProperty(createWindowsSecurity, 'cleanupDirectories', { value: directories });
            process.once('exit', () => { for (const dir of directories) fs.rmSync(dir, { recursive: true, force: true }); });
        }
        createWindowsSecurity.cleanupDirectories.add(target);
    }
    function checkHelper() {
        localPath(queryPath); const stat = fs.lstatSync(queryPath);
        if (!stat.isFile() || stat.nlink !== 1 || fs.readFileSync(queryPath, 'utf8') !== queryScript) throw failed('validate', 'query helper changed');
        return queryPath;
    }
    function helperPath() {
        if (!queryPath) { const dir = createDirectory(); try { protect(dir, true); publishHelper(dir); } catch (error) { fs.rmSync(dir, { recursive: true, force: true }); throw error; } }
        return checkHelper();
    }
    async function helperPathAsync() {
        if (!queryPath) {
            if (!pendingQuery) pendingQuery = (async () => {
                const dir = createDirectory(); try { await protectAsync(dir, true); publishHelper(dir); } catch (error) { fs.rmSync(dir, { recursive: true, force: true }); throw error; }
            })();
            try { await pendingQuery; } finally { pendingQuery = undefined; }
        }
        return checkHelper();
    }
    function entriesFor(entries) {
        return entries.map(entry => {
            const target = localPath(path.resolve(entry.path)), stat = fs.lstatSync(target);
            // Windows components may have protected WinSxS hardlinks; managed files may not.
            if (!stat.isDirectory() && (!stat.isFile() || !entry.system && stat.nlink !== 1)) throw failed('validate', 'linked or nonordinary file');
            return { path: target, directory: entry.directory ?? entry.kind === 'directory', private: entry.private !== false, system: !!entry.system };
        });
    }
    function requestInput(action, lines) { return action + '\n' + process.pid + '\n' + lines.join('\n'); }
    function query(action, lines) { return parse(action, runFile(executable('cscript.exe'), ['//nologo', '//E:JScript', helperPath()], requestInput(action, lines), action)); }
    function entriesInput(entries) { return entriesFor(entries).map(entry => `${entry.system ? '2' : entry.private ? '1' : '0'}|${entry.directory ? 'd' : 'f'}|${encodeURIComponent(entry.path)}`); }
    function validatePaths(entries) { return query('validate', entriesInput(entries)); }
    async function validatePathsAsync(entries) {
        const lines = entriesInput(entries), helper = await helperPathAsync();
        return parse('validate', await runFileAsync(executable('cscript.exe'), ['//nologo', '//E:JScript', helper], requestInput('validate', lines), 'validate'));
    }
    const nativeSource = String.raw`
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Security.AccessControl;
using System.Diagnostics;
using System.Collections.Generic;
class ManagedAgyNative {
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool MoveFileEx(string source,string target,int flags);
 [DllImport("wintrust.dll",ExactSpelling=true,PreserveSig=true)] static extern int WinVerifyTrust(IntPtr hwnd,ref Guid action,ref TrustData data);
 [DllImport("advapi32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool SetFileSecurity(string path,uint information,byte[] descriptor);
 static string Snapshot(string target) {AccessControlSections sections=AccessControlSections.Owner|AccessControlSections.Group|AccessControlSections.Access;return System.Text.RegularExpressions.Regex.Replace((Directory.Exists(target)?(FileSystemSecurity)Directory.GetAccessControl(target,sections):File.GetAccessControl(target,sections)).GetSecurityDescriptorSddlForm(sections),"(D:[A-Z]*?)AI","$1");}
 static string Quote(string value){return "\""+value.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r","\\r").Replace("\n","\\n").Replace("\t","\\t")+"\"";}
 static void Print(string value){Console.WriteLine(Quote(value));}
 class Target {public Process process;public long started;}
 static List<Target> Targets(string expected,int excluded) {
  List<Target> targets=new List<Target>();foreach(Process p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(expected))) {
   if(p.Id==excluded){p.Dispose();continue;}try {string actual=p.MainModule.FileName;if(String.IsNullOrEmpty(actual))throw new Exception("unknown executable path");if(String.Equals(Path.GetFullPath(actual),expected,StringComparison.OrdinalIgnoreCase))targets.Add(new Target {process=p,started=p.StartTime.ToUniversalTime().Ticks});else p.Dispose();}catch(InvalidOperationException){if(!p.HasExited)throw;p.Dispose();}
  }return targets;
 }
 static bool Same(Target t,string expected) {try {t.process.Refresh();return !t.process.HasExited&&t.process.StartTime.ToUniversalTime().Ticks==t.started&&String.Equals(Path.GetFullPath(t.process.MainModule.FileName),expected,StringComparison.OrdinalIgnoreCase);}catch(InvalidOperationException){return false;}}
 static string Stop(string expected,int excluded) {
  expected=Path.GetFullPath(expected);List<Target> targets=Targets(expected,excluded);if(targets.Count==0)return "NONE";
  try {
   foreach(Target t in targets){if(!Same(t,expected)){if(t.process.HasExited)continue;throw new Exception("process identity changed");}if(t.process.MainWindowHandle!=IntPtr.Zero)t.process.CloseMainWindow();}
   System.Threading.Thread.Sleep(1500);
   foreach(Target t in targets){if(t.process.HasExited)continue;if(!Same(t,expected))throw new Exception("process identity changed");t.process.Kill();if(!t.process.WaitForExit(5000))throw new Exception("target process remains running");}
   List<Target> remaining=Targets(expected,excluded);foreach(Target t in remaining)t.process.Dispose();if(remaining.Count!=0)throw new Exception("target processes remain running");return "STOPPED";
  }finally{foreach(Target t in targets)t.process.Dispose();}
 }
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct FileInfo {public uint size; public string path; public IntPtr file; public IntPtr knownSubject;}
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct TrustData {public uint size;public IntPtr callback;public IntPtr sip;public uint ui;public uint revocation;public uint choice;public IntPtr info;public uint stateAction;public IntPtr state;public string url;public uint flags;public uint context;public IntPtr settings;}
 static int Main(string[] args) {
  try {
   Console.OutputEncoding=new System.Text.UTF8Encoding(false);
   if(args.Length==4&&args[0]=="guard") {using(System.Threading.Mutex mutex=new System.Threading.Mutex(false,args[1])){bool acquired=false;try{try{acquired=mutex.WaitOne(1000);}catch(System.Threading.AbandonedMutexException){acquired=true;}
    // Publish only after closing the file: observing existence must imply it is readable/deletable.
    string pending=args[2]+".pending";File.WriteAllText(pending,acquired?"OWNED":"BUSY");File.Move(pending,args[2]);
    if(!acquired)return 1;using(Process owner=Process.GetProcessById(Int32.Parse(args[3]))){while(File.Exists(args[2])&&!owner.HasExited)System.Threading.Thread.Sleep(10);}return 0;}finally{if(acquired)mutex.ReleaseMutex();}}}
   if(args.Length==3&&args[0]=="stop"){Console.WriteLine(Stop(args[1],Int32.Parse(args[2])));return 0;}
   if(args.Length==2&&args[0]=="snapshot"){Print(Snapshot(args[1]));return 0;}
   if(args.Length==3&&args[0]=="restore") {FileSecurity acl=new FileSecurity();acl.SetSecurityDescriptorSddlForm(args[2],AccessControlSections.Owner|AccessControlSections.Group|AccessControlSections.Access);if(!SetFileSecurity(args[1],acl.AreAccessRulesProtected?0x80000007u:0x20000007u,acl.GetSecurityDescriptorBinaryForm()))throw new System.ComponentModel.Win32Exception();Print(Snapshot(args[1]));return 0;}
   if(args.Length==3&&args[0]=="replace") {if(!MoveFileEx(args[1],args[2],9))throw new System.ComponentModel.Win32Exception();Console.WriteLine("true");return 0;}
   if(args.Length!=2||args[0]!="signature")throw new Exception("unknown action");
   FileInfo file=new FileInfo();file.size=(uint)Marshal.SizeOf(typeof(FileInfo));file.path=args[1];
   IntPtr pointer=Marshal.AllocHGlobal(Marshal.SizeOf(typeof(FileInfo)));Marshal.StructureToPtr(file,pointer,false);
   TrustData data=new TrustData();data.size=(uint)Marshal.SizeOf(typeof(TrustData));data.ui=2;data.choice=1;data.info=pointer;data.stateAction=1;data.flags=0x1010;
   Guid action=new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE");int status;
   try {status=WinVerifyTrust(IntPtr.Zero,ref action,ref data);}finally{data.stateAction=2;WinVerifyTrust(IntPtr.Zero,ref action,ref data);Marshal.DestroyStructure(pointer,typeof(FileInfo));Marshal.FreeHGlobal(pointer);}
   X509Certificate2 certificate=new X509Certificate2(X509Certificate.CreateFromSignedFile(args[1]));string signer=certificate.Thumbprint;
   Console.WriteLine("{\"status\":\""+(status==0?"Valid":status==unchecked((int)0x80096010)?"HashMismatch":"Rejected")+"\",\"kind\":\"Authenticode\",\"signer\":\""+signer+"\",\"publisher\":"+Quote(certificate.GetNameInfo(X509NameType.SimpleName,false))+",\"subject\":"+Quote(certificate.Subject)+",\"trustResult\":"+status+"}");return 0;
  }catch(Exception error){Console.Error.WriteLine(error.Message);return 1;}
 }
}
`;
    let nativeDigest;
    function nativeHelper() {
        helperPath();
        if (!nativePath) {
            const compiler = path.join(system, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
            validatePaths([
                ...[system, path.join(system, 'Microsoft.NET'), path.join(system, 'Microsoft.NET', 'Framework64'), path.dirname(compiler)].map(target => ({ path: target, kind: 'directory', private: false, system: true })),
                ...[compiler, path.join(path.dirname(compiler), 'System.dll')].map(target => ({ path: target, kind: 'file', private: false, system: true })),
            ]);
            const source = path.join(directory, 'native.cs'), target = path.join(directory, 'native.exe');
            fs.writeFileSync(source, nativeSource, { flag: 'wx' });
            runFile(compiler, ['/noconfig', '/nologo', '/target:exe', '/platform:x64', '/optimize+', '/reference:' + path.join(path.dirname(compiler), 'System.dll'), '/out:' + target, source], '', 'compile');
            validatePaths([{ path: target, kind: 'file' }]);
            nativeDigest = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex'); nativePath = target;
        }
        localPath(nativePath);
        if (fs.lstatSync(nativePath).nlink !== 1 || crypto.createHash('sha256').update(fs.readFileSync(nativePath)).digest('hex') !== nativeDigest) throw failed('native-helper', 'compiled helper changed');
        return nativePath;
    }
    return {
        validatePaths, validatePathsAsync, protect,
        noReparsePaths: paths => query('noReparse', paths.map(target => `0|f|${encodeURIComponent(localPath(path.resolve(target)))}`)),
        snapshot(target) { localPath(target); query('noReparse', [`0|f|${encodeURIComponent(target)}`]); return parse('snapshot', runFile(nativeHelper(), ['snapshot', target], '', 'snapshot')); },
        restore(target, sddl) { localPath(target); query('noReparse', [`0|f|${encodeURIComponent(target)}`]); const actual = parse('restore', runFile(nativeHelper(), ['restore', target, sddl], '', 'restore')); if (actual !== sddl) throw failed('restore', 'security descriptor differs'); },
        replace(temp, target) { localPath(temp); localPath(target); query('noReparse', [temp, target].map(p => `0|f|${encodeURIComponent(p)}`)); return parse('replace', runFile(nativeHelper(), ['replace', temp, target], '', 'replace')); },
        signature(target) { localPath(target); query('noReparse', [`0|f|${encodeURIComponent(target)}`]); return parse('signature', runFile(nativeHelper(), ['signature', target], '', 'signature')); },
        processes(names, execFileSyncOverride) {
            if (!Array.isArray(names) || !names.length || names.length > 16 || names.some(name => !/^[A-Za-z0-9_. -]+\.exe$/.test(name))) throw failed('processes', 'invalid process names');
            const lines = names.map(encodeURIComponent);
            if (execFileSyncOverride && execFileSyncOverride !== cp.execFileSync) return parse('processes', execFileSyncOverride(executable('cscript.exe'), ['//nologo', '//E:JScript', '<managed-process-query>'], { input: requestInput('processes', lines), encoding: 'utf8', windowsHide: true }).trim());
            return query('processes', lines);
        },
        stopProcesses(expectedPath, excludedPid, execFileSyncOverride) {
            if (!Number.isInteger(excludedPid) || excludedPid < 1) throw failed('stop', 'invalid excluded process');
            if (execFileSyncOverride && execFileSyncOverride !== cp.execFileSync) return execFileSyncOverride('<managed-native-stop>', ['stop', expectedPath, String(excludedPid)], { encoding: 'utf8', windowsHide: true }).trim();
            localPath(expectedPath); const output = runFile(nativeHelper(), ['stop', expectedPath, String(excludedPid)], '', 'stop');
            if (!['NONE', 'STOPPED'].includes(output)) throw failed('stop', 'unknown stop result'); return output;
        },
        withRecoveryLock(root, callback) {
            const name = 'Global\\AntigravityManagedRecovery-' + crypto.createHash('sha256').update(sidSync() + '\n' + root.toLowerCase()).digest('hex');
            const helper = nativeHelper(), ready = path.join(directory, 'guard-' + crypto.randomBytes(16).toString('hex'));
            const child = cp.spawn(helper, ['guard', name, ready, String(process.pid)], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
            child.on('error', () => {}); child.stdin.on('error', () => {});
            try {
                const deadline = Date.now() + 10000, wait = new Int32Array(new SharedArrayBuffer(4));
                while (!fs.existsSync(ready) && Date.now() < deadline && child.pid) Atomics.wait(wait, 0, 0, 10);
                if (!fs.existsSync(ready) || fs.readFileSync(ready, 'utf8') !== 'OWNED') throw Object.assign(new Error('another managed recovery owns the recovery lock'), { code: 'recovery-locked' });
                return callback();
            } finally { child.stdin.end(); if (fs.existsSync(ready)) fs.unlinkSync(ready); }
        },
    };
}

module.exports = { createWindowsSecurity };
