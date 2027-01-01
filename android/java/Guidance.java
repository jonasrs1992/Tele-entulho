package br.com.teleentulho.equipe;

import android.app.Activity;
import android.media.AudioAttributes;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.view.WindowManager;
import java.util.Locale;

/** Voz e tela ativa somente quando o motorista está com o guia aberto. */
final class Guidance {
    private final Activity activity;
    private TextToSpeech engine;
    private boolean ready,closed;
    volatile boolean failed;
    private String pending;
    private long queued;
    Guidance(Activity activity){this.activity=activity;}
    void screen(boolean active){
        TripService.frequency(active);
        int flag=WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
        if(active)activity.getWindow().addFlags(flag);
        else activity.getWindow().clearFlags(flag);
    }
    void say(String phrase){
        if(closed||failed)return;
        pending=phrase;queued=SystemClock.elapsedRealtime();
        if(ready){play();return;}
        if(engine!=null)return;
        try{
            engine=new TextToSpeech(activity.getApplicationContext(), result->
                activity.getWindow().getDecorView().post(()->init(result)));
        }catch(RuntimeException e){failed=true;}
    }
    private void init(int result){
        if(closed)return;
        try{
            Locale pt=new Locale("pt","BR");
            if(result!=TextToSpeech.SUCCESS||engine.setLanguage(pt)<0){failed=true;return;}
            Voice voice=engine.getVoice();
            if(voice==null||!pt.equals(voice.getLocale())||voice.isNetworkConnectionRequired()){
                voice=null;
                for(Voice v:engine.getVoices()){
                    if(pt.equals(v.getLocale())&&!v.isNetworkConnectionRequired()){voice=v;break;}
                }
                if(voice==null||engine.setVoice(voice)!=TextToSpeech.SUCCESS){failed=true;return;}
            }
            engine.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            engine.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener(){
                public void onStart(String id){}
                public void onDone(String id){}
                public void onError(String id){failed=true;}
            });
            ready=true;play();
        }catch(RuntimeException e){failed=true;}
    }
    private void play(){
        String msg=pending;pending=null;
        if(msg==null||SystemClock.elapsedRealtime()-queued>7000)return;
        try{
            if(engine.speak(msg,TextToSpeech.QUEUE_FLUSH,null,"tele-"+queued)!=TextToSpeech.SUCCESS)failed=true;
        }catch(RuntimeException e){failed=true;}
    }
    void stop(){
        pending=null;
        if(engine!=null&&ready)engine.stop();
    }
    void pause(){stop();screen(false);}
    void destroy(){
        closed=true;
        pause();
        if(engine!=null)engine.shutdown();
        engine=null;
    }
}
