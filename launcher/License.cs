using System;
using System.IO;
using System.Text;
using System.Security.Cryptography;
using Microsoft.Win32;
using System.Windows.Forms;
using System.Drawing;
using System.Linq;
class Entitlement {
 public const string Pub=@"<RSAKeyValue><Modulus>mHbfKqydt/VyE12puizvsbfFgWtcTck2Q5RbcPe0jtD96tu9vo2dtVgLj88gMINnCtEqkm4rlz5y5B1q9KM2KLdwyrY1quAJIHrMrMfiIwv19Wd0raGjtG2CDcW8bgHUNV0hM+l6EYhKuE5BDJ7Sp+YU7QvNOg8V/rwh5doRMZUWDnrJ9ViF1PgCsVd/Zvr3O80NcCaKy0ZPg2MQ20F9rUX40dNQbCxbLMUIikU+vlJrycvoQ+fag+iD2YumHAYGaxynKdRl4Dw8f+R4jKQpUVY5HQ0XoafC4hTyhc+uMEr2CTJIgiYgEg7B/2bcJt0uCOD9MaTwd19zg36s/CyLDYxLs/XpR393ELZPKrILfkFeyJaVLMegxQHRe+74/3tceaXpHlD8vSajU7VYVo1z9iIahkOZ4FbAx3hT3JV3QztU+PX8pqt5LfWZy1asZKQl2qvc092uUhUDG5mQIxRTQKRpl6wLOVoi9bfsysALPddJYuuEctuZ7IFKQM+lfxD1</Modulus><Exponent>AQAB</Exponent></RSAKeyValue>";
 public static byte[] Bytes(string x){return Encoding.UTF8.GetBytes(x);}
 public static string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),"ZeroG.Packaging.63");
 public static string Machine(){
  using(var key=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography")){
   string id=(string)key.GetValue("MachineGuid");
   if(string.IsNullOrWhiteSpace(id))throw new Exception("无法读取 Windows 设备标识。");
   using(var h=SHA256.Create())return "ZG-"+BitConverter.ToString(h.ComputeHash(Bytes("ZeroG.Packaging.v1/"+id.ToLowerInvariant())),0,16).Replace("-","");
  }
 }
 public static byte[] Payload(string m){return Bytes("ZeroG.Packaging|permanent|1|"+m);}
 public static bool Valid(string m,string code){
  try{
   if(!code.StartsWith("ZG1."))return false;
   using(var rsa=new RSACryptoServiceProvider()){rsa.PersistKeyInCsp=false;rsa.FromXmlString(Pub);return rsa.VerifyData(Payload(m),"SHA256",Convert.FromBase64String(code.Substring(4)));}
  }catch{return false;}
 }
 public static int Remaining(long start,long last,long now){
  if(start<=0||last<start||now<last-TimeSpan.TicksPerMinute*5||now<start)return 0;
  return Math.Max(0,30-(int)((Math.Max(now,last)-start)/TimeSpan.TicksPerDay));
 }
 public static string Status;
 static string Seal(string s){return Convert.ToBase64String(ProtectedData.Protect(Bytes(s),Bytes("ZG63"),DataProtectionScope.LocalMachine));}
 static string Read(string file){return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(File.ReadAllText(file)),Bytes("ZG63"),DataProtectionScope.LocalMachine));}
 public static bool Check(){
  try{
   string m=Machine();Directory.CreateDirectory(Root);
   string key=Path.Combine(Root,"license"),trial=Path.Combine(Root,"trial");
   if(File.Exists(key)&&Valid(m,File.ReadAllText(key).Trim())){Status="已永久激活";return true;}
   long now=DateTime.UtcNow.Ticks;
   using(var k=Registry.CurrentUser.CreateSubKey(@"Software\ZeroG.Packaging.63")){
    string seen=k.GetValue("seen") as string;
    if(!File.Exists(trial)&&seen==null&&!File.Exists(key)){
     using(var stream=new FileStream(trial,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
      byte[] data=Bytes(Seal(m+"|"+now));stream.Write(data,0,data.Length);
     }
    }
    string[] pair=Read(trial).Split('|');
    if(pair[0]!=m)throw new Exception();
    long start=long.Parse(pair[1]),last=seen==null?start:long.Parse(seen);
    int days=Remaining(start,last,now);
    if(days<=0){Status="试用结束或系统时间异常";return false;}
    if(now>last)k.SetValue("seen",now.ToString());
    Status="全功能试用 · 剩余 "+days+" 天";return true;
   }
  }catch{Status="授权记录不可用，请检查本机时间及 ProgramData 权限";return false;}
 }
 public static void Put(string code){
  if(!Valid(Machine(),code))throw new Exception("激活码无效或与本机不匹配。");
  Directory.CreateDirectory(Root);
  string key=Path.Combine(Root,"license");
  string tmp=key+Guid.NewGuid().ToString("N");
  try{File.WriteAllText(tmp,code);if(File.Exists(key))File.Replace(tmp,key,null);else File.Move(tmp,key);}
  finally{if(File.Exists(tmp))File.Delete(tmp);}
 }
 public static bool ShowLicense(){
  bool ok=Check();string m;try{m=Machine();}catch(Exception ex){MessageBox.Show(ex.Message);return false;}
  using(Form f=new Form()){
   f.Text="零重力包装设计实验室   /   设备授权";f.ClientSize=new Size(548,366);f.StartPosition=FormStartPosition.CenterScreen;f.FormBorderStyle=FormBorderStyle.FixedDialog;f.MaximizeBox=false;
   f.Font=new Font("Microsoft YaHei UI",10);f.BackColor=Color.FromArgb(27,29,31);f.ForeColor=Color.White;
   var status=new Label{Text=Status,ForeColor=Color.FromArgb(205,249,96)};status.SetBounds(24,20,500,32);
   var tip=new Label{Text="发送机器码给授权方，再粘贴收到的完整激活码。"};tip.SetBounds(24,60,500,27);
   var id=new TextBox{Text=m,ReadOnly=true};id.SetBounds(24,96,390,32);
   var copy=new Button{Text="复制机器码",FlatStyle=FlatStyle.Flat};copy.SetBounds(420,94,104,34);
   copy.Click+=(o,e)=>{try{Clipboard.SetText(m);copy.Text="已复制";}catch{id.SelectAll();id.Focus();}};
   var input=new TextBox{Multiline=true,ScrollBars=ScrollBars.Vertical,MaxLength=1800};input.SetBounds(24,148,500,132);
   var apply=new Button{Text="激活本机",FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(205,249,96),ForeColor=Color.Black};apply.SetBounds(392,302,132,39);
   apply.Click+=(o,e)=>{try{Put(input.Text.Trim());ok=Check();MessageBox.Show(Status);if(ok)f.Close();}catch(Exception ex){MessageBox.Show(ex.Message);}};
   f.Controls.AddRange(new Control[]{status,tip,id,copy,input,apply});f.ShowDialog();
  }
  return ok;
 }
}
