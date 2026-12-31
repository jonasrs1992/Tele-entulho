package br.com.teleentulho.equipe;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import org.json.*;

final class Fixes {
    static boolean precise(Context c){
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    static boolean gps(Context c){
        try{return precise(c)&&c.getSystemService(LocationManager.class).isProviderEnabled(LocationManager.GPS_PROVIDER);}
        catch(Exception e){return false;}
    }
    static long age(Location l){return SystemClock.elapsedRealtime()-l.getElapsedRealtimeNanos()/1000000L;}
    static boolean usable(Location l){
        return l!=null && l.hasAccuracy() && l.getAccuracy()>0 && l.getAccuracy()<=120 &&
            age(l)>=0 && age(l)<=15000 && Math.abs(l.getLatitude())<85 && Math.abs(l.getLongitude())<=180;
    }
    static JSONArray position(Location l){
        try{return new JSONArray().put(l.getLatitude()).put(l.getLongitude()).put(Math.ceil(l.getAccuracy())).put(System.currentTimeMillis()-age(l));}
        catch(JSONException e){return new JSONArray();}
    }
    static void watch(Context c,LocationListener l,long ms){
        LocationManager manager=c.getSystemService(LocationManager.class);
        manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,ms,0,l,Looper.getMainLooper());
        try{
            if(manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
                manager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER,Math.max(ms,4000),0,l,Looper.getMainLooper());
        }catch(Exception ignored){}
    }
    static void clear(Context c,LocationListener l){
        try{c.getSystemService(LocationManager.class).removeUpdates(l);}catch(Exception ignored){}
    }
}
