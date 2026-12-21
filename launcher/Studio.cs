using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyTitle("零重力包装设计实验室")]
[assembly:System.Reflection.AssemblyVersion("6.5.1.0")]
class Studio:Form{
 const string Repo="wavmson316/zero-g-packaging-studio";
 readonly Timer updateTimer=new Timer{Interval=86400000};
 bool checking;
 public static Version ParseRelease(string json){
  var release=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(json);
  if((bool)release["draft"]||(bool)release["prerelease"])return null;
  string tag=(string)release["tag_name"];
  if(tag=="v6.5-public")return new Version(6,5,0);
  if(!System.Text.RegularExpressions.Regex.IsMatch(tag,@"\Av?\d+\.\d+(\.\d+)?\z"))throw new FormatException();
  var version=new Version(tag.TrimStart('v'));
  return new Version(version.Major,version.Minor,Math.Max(0,version.Build));
 }
 public static async Task<Version> Latest(){
  using(var client=new System.Net.Http.HttpClient()){
   client.Timeout=TimeSpan.FromSeconds(12);
   client.DefaultRequestHeaders.UserAgent.ParseAdd("ZeroG-Studio");
   return ParseRelease(await client.GetStringAsync("https://api.github.com/repos/"+Repo+"/releases/latest").ConfigureAwait(false));
  }
 }
 async void CheckUpdate(bool manual){
  if(checking||leaving)return;
  checking=true;
  try{
   var latest=await Latest();
   if(leaving||IsDisposed)return;
   var current=typeof(Studio).Assembly.GetName().Version;
   if(latest!=null && latest>current){
    if(MessageBox.Show(this,"发现新版 V"+latest+"，当前为 V"+current.ToString(3)+"。\n打开 GitHub 发布页查看更新并下载？","零重力 · 软件更新",MessageBoxButtons.YesNo,MessageBoxIcon.Information)==DialogResult.Yes)
     Process.Start(new ProcessStartInfo("https://github.com/"+Repo+"/releases/latest"){UseShellExecute=true});
   }else if(manual)MessageBox.Show(this,"当前已是最新正式版 V"+current.ToString(3),NameText);
  }catch(Exception){
   if(manual&&!leaving&&!IsDisposed)MessageBox.Show(this,"暂时无法检查更新或打开发行页，请检查网络后重试。",NameText);
  }finally{checking=false;}
 }
 const string NameText="零重力包装设计实验室";
 static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
 readonly string runtime=Path.Combine(Root,"runtime");
 readonly WebView2 web=new WebView2();
 Process service;
 readonly ContextMenuStrip agentMenu=new ContextMenuStrip();

 readonly NotifyIcon tray=new NotifyIcon();
 readonly string closeFile=Path.Combine(Root,"Data","exit-on-close");
 bool leaving,quit,canHide;
 void RestoreStudio(){
  Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
  Activate();BringToFront();
 }
 void ExitStudio(){quit=true;Close();}

 string origin;
 [STAThread] static void Main(string[] args){
  if(args.Length==1&&args[0]=="--check-license"){Environment.ExitCode=Entitlement.Check()?0:23;return;}
  Application.EnableVisualStyles();
  Application.SetCompatibleTextRenderingDefault(false);
  try{
   if(!Entitlement.Check()&&!Entitlement.ShowLicense())return;
   Application.Run(new Studio());
  }catch(Exception ex){MessageBox.Show(ex.Message,NameText);}
 }
 Studio(){
  Text=NameText+"   ·   正在启动";
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  tray.Icon=Icon;tray.Text=NameText;
  tray.ContextMenuStrip=new ContextMenuStrip();
  tray.ContextMenuStrip.Items.Add("打开实验室",null,(o,a)=>RestoreStudio());
  tray.ContextMenuStrip.Items.Add("检查更新…",null,(o,a)=>{RestoreStudio();CheckUpdate(true);});
  updateTimer.Tick+=(o,a)=>CheckUpdate(false);
  tray.ContextMenuStrip.Items.Add("退出软件",null,(o,a)=>ExitStudio());
  tray.DoubleClick+=(o,a)=>RestoreStudio();
  AutoScaleDimensions=new SizeF(96,96);
  AutoScaleMode=AutoScaleMode.Dpi;
  WindowState=FormWindowState.Maximized;
  MinimumSize=new Size(840,620);
  BackColor=Color.FromArgb(25,26,29);
  web.Dock=DockStyle.Fill;
  web.DefaultBackgroundColor=BackColor;
  Controls.Add(web);
  var splash=new Panel{Dock=DockStyle.Fill,BackColor=Color.FromArgb(24,26,27)};
  var name=new Label{Text=NameText,AutoSize=true,Font=new Font("Microsoft YaHei UI",19),ForeColor=Color.White};
  var status=new Label{Text="ZERO.G    /    PACKAGING STUDIO     6.5.1",AutoSize=true,Font=new Font("Consolas",10),ForeColor=Color.FromArgb(205,249,96)};
  var sign=new PictureBox{Image=new Icon(Icon,128,128).ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom};
  splash.Controls.AddRange(new Control[]{name,status,sign});
  splash.Resize+=(o,e)=>{
   int x=splash.Width/2,y=splash.Height/2,h=Math.Max(32,name.Height*2);
   sign.SetBounds(x-h/2,y-h-name.Height/2,h,h);
   name.Location=new Point(x-name.Width/2,y);
   status.Location=new Point(x-status.Width/2,y+name.Height+status.Height/2);
  };
  Controls.Add(splash);splash.BringToFront();
  web.NavigationCompleted+=(o,e)=>{if(!splash.IsDisposed){splash.Dispose();web.Focus();}};
  agentMenu.Items.Add("Codex   ·   复制 PowerShell 注册命令",null,(s,e)=>{
    string node=Path.Combine(runtime,"node.exe").Replace("'","''");
    string script=Path.Combine(runtime,"studio.mjs").Replace("'","''");
    Copy("codex mcp add zero_packaging -- '"+node+"' '"+script+"' mcp","在 PowerShell 中运行已复制的命令，然后重启 Codex。");
  });
  agentMenu.Items.Add("DSH / MCP   ·   复制配置",null,(s,e)=>Copy(File.ReadAllText(Path.Combine(Root,"Agent","mcp.json")),"将配置合并到支持本地 stdio 的 MCP 客户端。"));
  agentMenu.Items.Add("复制包装设计任务模板",null,(s,e)=>Copy(File.ReadAllText(Path.Combine(Root,"Agent","prompt.txt")),"已复制，可在已连接的 Agent 中修改任务。"));
  agentMenu.Items.Add("接入说明",null,(s,e)=>MessageBox.Show(this,"Codex\n从外部 MCP 菜单复制注册命令，在 PowerShell 中运行，重启 Codex。\n\nDSH 或其他客户端\n复制配置并合并到客户端的本地 stdio MCP 设置，重新连接 zero_packaging。\n\n软件内使用 AI 设计可直接按 Ctrl + J。","外部 MCP 接入说明",MessageBoxButtons.OK,MessageBoxIcon.Information));
  var clock=new System.Windows.Forms.Timer{Interval=60000};
  clock.Tick+=(o,e)=>{if(!Entitlement.Check()){clock.Stop();while(!Entitlement.ShowLicense()){
   if(MessageBox.Show("退出会丢失尚未保存的更改。选择取消可保持窗口并返回激活。",NameText,MessageBoxButtons.OKCancel,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)==DialogResult.OK){ExitStudio();return;}
   }clock.Start();}};
  clock.Start();
  Shown+=async(s,e)=>{try{await Launch();}catch(Exception ex){if(!leaving){MessageBox.Show(ex.Message,NameText);ExitStudio();}}};
 }
 void Copy(string text,string msg){Clipboard.SetText(text);MessageBox.Show(msg,NameText);}
 async Task Launch(){
  var ready=new TaskCompletionSource<string>();
  var log=new System.Text.StringBuilder();
  var info=new ProcessStartInfo(Path.Combine(runtime,"node.exe"),"studio.mjs"){
   WorkingDirectory=runtime,CreateNoWindow=true,UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true,RedirectStandardInput=true,StandardErrorEncoding=System.Text.Encoding.UTF8
  };
  service=new Process{StartInfo=info,EnableRaisingEvents=true};
  service.ErrorDataReceived+=(s,e)=>{if(e.Data!=null)lock(log){log.AppendLine(e.Data);}};
  service.OutputDataReceived+=(s,e)=>{if(e.Data!=null && e.Data.StartsWith("OpenBox3D: http://127.0.0.1:"))ready.TrySetResult(e.Data.Substring(11));};
  service.Exited+=(s,e)=>{if(!ready.TrySetResult(null) && !leaving && IsHandleCreated)BeginInvoke((Action)(()=>{if(!leaving)MessageBox.Show("本地服务已停止。请关闭窗口后重新启动。",NameText);}));};
  service.OutputDataReceived+=(s,e)=>{
   if(e.Data==null || !e.Data.StartsWith("ZG:") || leaving || !IsHandleCreated)return;
   string json=System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(e.Data.Substring(3)));
   BeginInvoke((Action)(()=>{if(!leaving && web.CoreWebView2!=null && web.Source.GetLeftPart(UriPartial.Authority)==origin)web.CoreWebView2.PostWebMessageAsJson(json);}));
  };
  service.Start(); service.BeginErrorReadLine();service.BeginOutputReadLine();
  if(await Task.WhenAny(ready.Task,Task.Delay(45000))!=ready.Task)throw new Exception("启动超时，请检查运行目录。");
  origin=await ready.Task;
  if(origin==null){service.WaitForExit();throw new Exception("无法启动，请检查是否已打开另一窗口、端口 58176 是否被占用或目录不可写。\n"+log.ToString().Replace("OpenBox3D","ZeroG"));}
  var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,"Data","WebView"));
  if(leaving)return;
  await web.EnsureCoreWebView2Async(env);
  web.CoreWebView2.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(origin+"/",StringComparison.OrdinalIgnoreCase)){e.Cancel=true;External(e.Uri);}};
  web.CoreWebView2.NewWindowRequested+=(s,e)=>{e.Handled=true;External(e.Uri);};
  web.CoreWebView2.DownloadStarting+=(s,e)=>{e.Handled=false;};
  web.CoreWebView2.WebMessageReceived+=(s,e)=>{
   if(!leaving && e.Source.StartsWith(origin+"/",StringComparison.Ordinal) && !service.HasExited){
    string data=e.WebMessageAsJson;
    if(data=="\"getClose\""||data=="\"exitClose\""||data=="\"trayClose\""){
     try{
      if(data=="\"exitClose\"")File.WriteAllText(closeFile,"1");
      if(data=="\"trayClose\"")File.Delete(closeFile);
     }catch(Exception){MessageBox.Show("无法保存关闭方式，请检查 Data 文件夹写入权限。",NameText);}
     web.CoreWebView2.ExecuteScriptAsync("document.getElementById('close65').value='"+(File.Exists(closeFile)?"exitClose":"trayClose")+"'");
     return;
    }
    if(data=="\"license\""){Entitlement.ShowLicense();web.CoreWebView2.ExecuteScriptAsync("window.zgStatus='"+Entitlement.Status+"';document.getElementById('zgLicense63').textContent=window.zgStatus+' · 设备授权'");return;}
    if(data=="\"mcp\""){agentMenu.Show(Cursor.Position);return;}
    if(data=="\"directory\""||data=="\"archive\""){
     string folder=Path.Combine(Root,"Data",data=="\"archive\""?"Studio":"Projects");
     Directory.CreateDirectory(folder);
     Process.Start("explorer.exe","\""+folder+"\"");return;
    }
    if(data=="\"refresh\""){
     if(MessageBox.Show("刷新会丢失未保存的手动修改。确认刷新？",NameText,MessageBoxButtons.YesNo)==DialogResult.Yes)web.Reload();
     return;
    }
    if(data.Length>600000||data.Contains("\n")||data.Contains("\r"))return;
    var bytes=System.Text.Encoding.UTF8.GetBytes(data+"\n");
    service.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
    service.StandardInput.BaseStream.Flush();
   }
  };
  await web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("window.zgStatus='"+Entitlement.Status+"'");
  await web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(File.ReadAllText(Path.Combine(runtime,"assistant-ui.js")));
  web.CoreWebView2.Navigate(origin+"/");
  Text=NameText;canHide=true;tray.Visible=true;
  updateTimer.Start();CheckUpdate(false);
 }
 void External(string link){
  Uri url;
  if(Uri.TryCreate(link,UriKind.Absolute,out url) && (url.Scheme=="https"||url.Scheme=="http"))Process.Start(new ProcessStartInfo(url.AbsoluteUri){UseShellExecute=true});
 }
 protected override void OnFormClosing(FormClosingEventArgs e){
  base.OnFormClosing(e);
  if(e.Cancel)return;
  if(canHide&&!quit&&e.CloseReason==CloseReason.UserClosing&&!File.Exists(closeFile)&&service!=null&&!service.HasExited){
   e.Cancel=true;Hide();return;
  }
  leaving=true;updateTimer.Dispose();tray.Visible=false;tray.Dispose();
  if(web.CoreWebView2!=null)web.Dispose();
  if(service!=null)try{
   if(!service.HasExited){service.StandardInput.Close();if(!service.WaitForExit(5000))service.Kill();}
  }catch(InvalidOperationException){}
 }
}


