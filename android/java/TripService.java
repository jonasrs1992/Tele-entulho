package br.com.teleentulho.equipe;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import org.json.*;
import java.io.*;
import java.net.URL;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

/** One service per current assignment. No disk queue, account token or automatic restart. */
public final class TripService extends Service implements LocationListener {
    static final String API="https://tele-entulho-equipe-sapiranga.uppergardenia16.chatgpt.site/api/team";
    static final String CHANNEL="atendimento_gps";
    static final int NOTICE=803;
    private static volatile TripService active;
    private static volatile String summary="{}";
    private static volatile Location recent;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Deque<Location> pending=new ArrayDeque<>();
    private volatile HttpsURLConnection connection;
    private JSONObject trip;
    private boolean busy,split=true,closed;
    private long began,lastContact,lastSent,lastFix,lastPing;
    private String title,lastMessage="";
    static String status(){return summary;}
    static Location last(){return recent;}
    private boolean fast;
    static void frequency(boolean navigating){
        TripService s=active;
        if(s==null||s.closed||s.fast==navigating)return;
        try{
            Fixes.watch(s,s,navigating?1000:3000);
            s.fast=navigating;
        }catch(Exception ignored){}
    }
    static boolean notifications(Context c){
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        NotificationChannel channel=manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled()&&(channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static void finish(String link){
        TripService s=active;
        if(s!=null && s.trip!=null && link.equals(s.trip.optString("link")))s.end();
    }
    public IBinder onBind(Intent intent){return null;}
    private Notification note(String message){
        Intent open=new Intent(this,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap=PendingIntent.getActivity(this,0,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.pin)
            .setContentTitle(title).setContentText(message).setContentIntent(tap).setCategory(Notification.CATEGORY_SERVICE)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC);
        if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
    public int onStartCommand(Intent intent,int flags,int startId){
        try{
            if(active==this)return START_NOT_STICKY;
            trip=new JSONObject(intent.getStringExtra("trip"));
            if(!trip.getString("link").matches("[a-f0-9]{64}")||!Fixes.gps(this)||!notifications(this)){end();return START_NOT_STICKY;}
            title="Tele Entulho · OS "+trip.getInt("seq")+" · GPS ativo";
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Localização durante o serviço",NotificationManager.IMPORTANCE_LOW));
            String message="Compartilhando o percurso com a administração";
            if(Build.VERSION.SDK_INT>=29)startForeground(NOTICE,note(message),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(NOTICE,note(message));
            active=this;
            lastMessage=message;
            began=lastContact=SystemClock.elapsedRealtime();
            lastSent=System.currentTimeMillis();
            lastFix=began;
            publish(message);
            Fixes.watch(this,this,3000);
            main.post(pulse);
        }catch(Exception e){end();}
        return START_NOT_STICKY;
    }
    private void publish(String body){
        if(closed)return;
        try{
            summary=trip.put("lastOk",lastSent).put("message",body).put("problem",!body.startsWith("Compartilhando")).toString();
            if(!body.equals(lastMessage)){
                lastMessage=body;
                getSystemService(NotificationManager.class).notify(NOTICE,note(body));
            }
        }catch(Exception ignored){}
    }
    public void onProviderDisabled(String provider){if(LocationManager.GPS_PROVIDER.equals(provider))end();}
    public void onProviderEnabled(String provider){}
    public void onStatusChanged(String provider,int status,Bundle extras){}
    public void onLocationChanged(Location l){
        if(closed||!Fixes.usable(l))return;
        if(!Fixes.gps(this)){end();return;}
        if(recent!=null && recent.getElapsedRealtimeNanos()>=l.getElapsedRealtimeNanos())return;
        if(recent!=null && Fixes.age(recent)<4000 && l.getAccuracy()>recent.getAccuracy()*2)return;
        recent=new Location(l);
        lastFix=SystemClock.elapsedRealtime();
        if(pending.size()>=16){pending.removeFirst();split=true;}
        pending.addLast(recent);
        // Timers can pause on a locked screen. Use the location callback to drive sends as well.
        main.removeCallbacks(pulse);
        pulse.run();
    }
    private final Runnable pulse=new Runnable(){
        public void run(){
            if(closed)return;
            long time=SystemClock.elapsedRealtime();
            if(!Fixes.gps(TripService.this)||!notifications(TripService.this)||time-lastContact>300000L||time-began>=28800000L){end();return;}
            if(time-lastContact>20000L)publish("Sem conexão. Tentando enviar a localização…");
            else if(time-lastFix>25000L)publish("Aguardando um sinal de GPS mais preciso…");
            else publish("Compartilhando o percurso com a administração");
            if(!busy && time-lastPing>=(pending.isEmpty()?15000L:5000L))send(time);
            main.postDelayed(this,1000);
        }
    };
    private void send(long time){
        try{
            JSONArray samples=new JSONArray();
            while(!pending.isEmpty()){
                Location l=pending.removeFirst();
                long age=Fixes.age(l);
                if(age>55000||age<0){split=true;continue;}
                samples.put(new JSONArray().put(l.getLatitude()).put(l.getLongitude()).put(l.getAccuracy()).put(age).put(split?1:0));
                split=false;
            }
            final boolean hasFix=samples.length()>0;
            JSONObject body=new JSONObject().put("order",trip.getString("order")).put("run",trip.getString("run"))
                .put("link",trip.getString("link")).put("background",true).put("action",hasFix?"routePoint":"routeCheck");
            if(hasFix)body.put("samples",samples);
            final byte[] bytes=body.toString().getBytes("UTF-8");
            lastPing=time;busy=true;
            PowerManager.WakeLock lock=getSystemService(PowerManager.class)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"TeleEntulho:EnvioGPS");
            lock.acquire(18000L);
            worker.execute(()->{
                int code;
                try{code=post(bytes);}
                finally{if(lock.isHeld())lock.release();}
                main.post(()->{
                    if(closed)return;
                    busy=false;
                    if(code==200){
                        lastContact=SystemClock.elapsedRealtime();
                        if(hasFix)lastSent=System.currentTimeMillis();
                    }else if(code==401||code==403||code==410||code==400){end();}
                    else split=true;
                });
            });
        }catch(Exception e){end();}
    }
    private int post(byte[] bytes){
        HttpsURLConnection c=null;
        try{
            c=(HttpsURLConnection)new URL(API).openConnection();
            connection=c;
            if(active!=this)return 0;
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(8000);
            c.setRequestMethod("POST");c.setDoOutput(true);c.setFixedLengthStreamingMode(bytes.length);
            c.setRequestProperty("Content-Type","text/plain;charset=UTF-8");
            try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            int code=c.getResponseCode();
            if(code==200){
                if(c.getContentType()==null||!c.getContentType().startsWith("application/json"))return 0;
                try(InputStream stream=c.getInputStream()){byte[] scratch=new byte[512];while(stream.read(scratch)!=-1){}}
            }
            return code;
        }catch(Exception e){return 0;}
        finally{if(c!=null)c.disconnect();connection=null;}
    }
    private void end(){cleanup();stopSelf();}
    private void cleanup(){
        if(closed)return;
        closed=true;
        if(active==this){active=null;summary="{}";recent=null;}
        Fixes.clear(this,this);pending.clear();main.removeCallbacksAndMessages(null);
        HttpsURLConnection c=connection;
        if(c!=null)new Thread(c::disconnect).start();
        worker.shutdownNow();
        stopForeground(STOP_FOREGROUND_REMOVE);
    }
    public void onDestroy(){cleanup();super.onDestroy();}
}
