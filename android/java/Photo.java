package br.com.teleentulho.equipe;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.UUID;

// Only this application's temporary capture files can be granted to a camera.
public final class Photo extends ContentProvider {
    static final String AUTH="br.com.teleentulho.equipe.photo";
    static Uri next(){return Uri.parse("content://"+AUTH+"/"+UUID.randomUUID()+".jpg");}
    static File file(Context c,Uri uri){
        if(!AUTH.equals(uri.getAuthority()) || uri.getPathSegments().size()!=1 ||
                !uri.getLastPathSegment().matches("[a-f0-9-]{36}\\.jpg")) throw new SecurityException();
        return new File(c.getCacheDir(),"camera-"+uri.getLastPathSegment());
    }
    static void clean(Context c){
        File[] files=c.getCacheDir().listFiles();
        if(files!=null)for(File f:files)if(f.getName().startsWith("camera-"))f.delete();
    }
    public boolean onCreate(){return true;}
    public String getType(Uri uri){return "image/jpeg";}
    public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(getContext(),uri),ParcelFileDescriptor.parseMode(mode));
    }
    public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort){
        File f=file(getContext(),uri);
        String[] cols=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor m=new MatrixCursor(cols);
        MatrixCursor.RowBuilder row=m.newRow();
        for(String col:cols)row.add(OpenableColumns.DISPLAY_NAME.equals(col)?f.getName():OpenableColumns.SIZE.equals(col)?Long.valueOf(f.length()):null);
        return m;
    }
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int delete(Uri u,String s,String[] a){return 0;}
    public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
}
