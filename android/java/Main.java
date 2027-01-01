package br.com.teleentulho.equipe;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.graphics.Insets;
import android.location.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;

public final class Main extends Activity implements LocationListener {
    static final String ROOT="https://jonasrs1992.github.io/Tele-entulho/";
    static final String HOME=ROOT+"index.html";
    static final int ASK=41,PHOTO=42;
    private WebView app;
    private Guidance guidance;
    private volatile boolean visible;
    private boolean forTrip,asking;
    private String waiting;
    private Uri capture;
    private ValueCallback<Uri[]> callback;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Runnable timeout=()->result(null,"GPS sem sinal preciso. Vá para um local aberto e tente de novo.");

    public void onCreate(Bundle state){
        super.onCreate(state);
        Photo.clean(this);
        FrameLayout frame=new FrameLayout(this);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,w)->{
                Insets b=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(b.left,b.top,b.right,b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        guidance=new Guidance(this);
        app=new WebView(this);
        frame.addView(app,new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        WebSettings s=app.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        app.addJavascriptInterface(new GPS(),"TeleAndroid");
        app.setWebViewClient(new WebViewClient(){
            public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                // A memory or renderer failure must not crash a running location service.
                frame.removeView(view);
                view.destroy();
                if(app!=view)return true;
                app=null;waiting=null;callback=null;guidance.pause();
                main.removeCallbacks(timeout);Fixes.clear(Main.this,Main.this);
                LinearLayout box=new LinearLayout(Main.this);
                box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);
                int px=(int)(24*getResources().getDisplayMetrics().density);
                box.setPadding(px,px,px,px);
                TextView message=new TextView(Main.this);
                message.setTextSize(17);message.setPadding(0,0,0,px);
                message.setText("O Android interrompeu a tela do Tele Entulho. Reabra o app e confira a ordem. Se acontecer de novo, atualize o Android System WebView pela Play Store.");
                Button again=new Button(Main.this);
                again.setText("Reabrir Tele Entulho");again.setOnClickListener(v->recreate());
                box.addView(message);box.addView(again);
                frame.addView(box,new FrameLayout.LayoutParams(-1,-1));
                return true;
            }
            public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                Uri u=request.getUrl();
                if(!request.isForMainFrame())return true;
                if(HOME.equals(u.toString()))return false;
                if("tel".equals(u.getScheme())&&u.getSchemeSpecificPart().matches("[+0-9]+"))open(new Intent(Intent.ACTION_DIAL,u));
                else if("https".equals(u.getScheme())&&Arrays.asList("waze.com","wa.me","www.openstreetmap.org","www.ibge.gov.br","leafletjs.com").contains(u.getHost()))
                    open(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));
                return true;
            }
            public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(!r.isForMainFrame()&&url.equals(TripService.API)&&r.getMethod().equals("POST"))return null;
                if(url.startsWith(ROOT)){
                    String file=url.substring(ROOT.length());
                    boolean home=r.isForMainFrame()&&file.equals("index.html");
                    if(home||Arrays.asList("icone-192.png","icone-adaptavel.png","icone-512.png","manifest.webmanifest",
                            "navegacao/rotas-9.js","navegacao/guia-9.js","navegacao/guia-9.css","navegacao/vias-9.json").contains(file)){
                        try{
                            String type=home?"text/html":file.endsWith(".png")?"image/png":
                                file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":
                                file.endsWith(".json")?"application/json":"application/manifest+json";
                            HashMap<String,String> headers=new HashMap<>();
                            headers.put("Cache-Control","no-store");
                            headers.put("Content-Security-Policy","default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' data: blob:; connect-src 'self' "+TripService.API+"; manifest-src 'self'; frame-src 'none'; base-uri 'none'; form-action 'none'");
                            return new WebResourceResponse(type,file.endsWith(".png")?null:"UTF-8",200,"OK",headers,getAssets().open(file));
                        }catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        app.setWebChromeClient(new WebChromeClient(){
            public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams spec){
                if(callback!=null)callback.onReceiveValue(null);
                callback=cb;capture=null;
                Intent i=new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
                if(spec.isCaptureEnabled()){
                    capture=Photo.next();
                    i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,capture);
                       ;
                    i.setClipData(ClipData.newRawUri("Comprovante",capture));
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                }
                try{startActivityForResult(i,PHOTO);}
                catch(Exception e){callback.onReceiveValue(null);callback=null;warn("Não foi possível abrir a foto. Tente pela galeria.");}
                return true;
            }
        });
        app.loadUrl(HOME);
    }
    protected void onActivityResult(int request,int code,Intent data){
        super.onActivityResult(request,code,data);
        if(request!=PHOTO||callback==null)return;
        Uri chosen=null;
        if(capture!=null){
            revokeUriPermission(capture,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if(code==RESULT_OK&&Photo.file(this,capture).length()>0)chosen=capture;
        }else if(code==RESULT_OK&&data!=null&&data.getData()!=null){
            Uri u=data.getData();
            if("content".equals(u.getScheme())&&!Photo.AUTH.equals(u.getAuthority()))chosen=u;
        }
        callback.onReceiveValue(chosen==null?null:new Uri[]{chosen});callback=null;capture=null;
    }
    private void warn(String msg){Toast.makeText(this,msg,Toast.LENGTH_LONG).show();}
    private void open(Intent i){
        try{startActivity(i);}catch(Exception e){warn("Nenhum aplicativo disponível para este link.");}
    }

    public final class GPS {
        @JavascriptInterface public void locate(String key,boolean service){
            runOnUiThread(()->{
                if(!visible||key==null||!key.matches("[a-f0-9-]{36}"))return;
                if(waiting!=null)result(null,"Aguarde a leitura do GPS.");
                waiting=key;forTrip=service;
                ArrayList<String> ask=new ArrayList<>();
                if(!Fixes.precise(Main.this)){
                    ask.add(Manifest.permission.ACCESS_COARSE_LOCATION);
                    ask.add(Manifest.permission.ACCESS_FINE_LOCATION);
                }
                if(service&&Build.VERSION.SDK_INT>=33&&!TripService.notifications(Main.this))ask.add(Manifest.permission.POST_NOTIFICATIONS);
                if(!ask.isEmpty()){
                    asking=true;
                    requestPermissions(ask.toArray(new String[0]),ASK);
                }else locateNow();
            });
        }
        @JavascriptInterface public String position(String link){
            if(!visible||link==null||!Fixes.gps(Main.this))return "";
            try{
                Location l=TripService.last();
                if(!link.equals(new JSONObject(TripService.status()).getString("link"))||!Fixes.usable(l))return "";
                return Fixes.position(l).toString();
            }catch(Exception ex){return "";}
        }
        @JavascriptInterface public void voice(String text){
            if(text==null||text.length()>300)return;
            runOnUiThread(()->{
                if(text.isEmpty())guidance.stop();
                else if(visible&&Fixes.gps(Main.this)&&!"{}".equals(TripService.status()))guidance.say(text);
            });
        }
        @JavascriptInterface public boolean voiceError(){return guidance.failed;}
        @JavascriptInterface public void guiding(boolean active){
            runOnUiThread(()->guidance.screen(active&&visible&&!"{}".equals(TripService.status())));
        }
        @JavascriptInterface public String status(){return TripService.status();}
        @JavascriptInterface public boolean begin(String spec){
            if(!visible||!Fixes.gps(Main.this)||!TripService.notifications(Main.this)||spec==null||spec.length()>1500)return false;
            try{
                JSONObject data=new JSONObject(spec);
                if(!data.getString("link").matches("[a-f0-9]{64}")||data.getInt("seq")<1)return false;
                if(!TripService.status().equals("{}"))return data.getString("link").equals(new JSONObject(TripService.status()).getString("link"));
                startForegroundService(new Intent(Main.this,TripService.class).putExtra("trip",spec));
                return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public void end(String link){runOnUiThread(()->TripService.finish(link));}
        @JavascriptInterface public boolean ready(boolean service){return visible&&Fixes.gps(Main.this)&&(!service||TripService.notifications(Main.this));}
    }
    public void onRequestPermissionsResult(int code,String[] permissions,int[] grant){
        super.onRequestPermissionsResult(code,permissions,grant);
        if(code==ASK){
            asking=false;
            if(waiting!=null)locateNow();
        }
    }
    private void locateNow(){
        if(!Fixes.precise(this)){result(null,"Permita a localização precisa nas configurações do Tele Entulho.");return;}
        if(forTrip&&!TripService.notifications(this)){result(null,"Permita as notificações do Tele Entulho para acompanhar o GPS em serviço.");return;}
        if(!Fixes.gps(this)){result(null,"Ative a localização do celular e tente novamente.");return;}
        Location l=TripService.last();
        if(Fixes.usable(l)&&Fixes.age(l)<5000){result(l,null);return;}
        try{Fixes.watch(this,this,1000);main.postDelayed(timeout,25000);}
        catch(Exception e){result(null,"Não foi possível obter a localização. Verifique o GPS.");}
    }
    public void onLocationChanged(Location l){if(waiting!=null&&Fixes.gps(this)&&Fixes.usable(l))result(l,null);}
    public void onProviderDisabled(String provider){if(LocationManager.GPS_PROVIDER.equals(provider))result(null,"Ative o GPS para continuar.");}
    public void onProviderEnabled(String provider){}
    public void onStatusChanged(String p,int status,Bundle b){}
    private void result(Location loc,String error){
        String key=waiting;waiting=null;
        main.removeCallbacks(timeout);Fixes.clear(this,this);
        if(key==null||app==null)return;
        String response=loc==null?JSONObject.quote(error):Fixes.position(loc).toString();
        app.evaluateJavascript("window.teleFix && window.teleFix("+JSONObject.quote(key)+","+response+")",null);
    }
    public void onBackPressed(){
        if(app==null){moveTaskToBack(true);return;}
        app.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){if(!d.classList.contains('saving'))d.close();return true}return !!(window.TeleGuide&&TeleGuide.back())})()",
            r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
    protected void onResume(){super.onResume();visible=true;if(app!=null)app.onResume();}
    protected void onPause(){visible=false;guidance.pause();if(app!=null)app.onPause();super.onPause();}
    protected void onStop(){
        if(waiting!=null&&!asking)result(null,"Volte ao aplicativo e tente novamente.");
        super.onStop();
    }
    protected void onDestroy(){
        guidance.destroy();
        Fixes.clear(this,this);main.removeCallbacksAndMessages(null);
        if(callback!=null)callback.onReceiveValue(null);
        if(app!=null){app.removeJavascriptInterface("TeleAndroid");app.destroy();app=null;}
        Photo.clean(this);
        super.onDestroy();
    }
}
