# Tele Entulho para Android

O motorista instala o [APK da equipe](https://jonasrs1992.github.io/Tele-entulho/Tele-Entulho-Android.apk) e entra com o mesmo usuário do painel. Sincronize os envios pendentes no navegador antes de mudar de aplicativo. O login e os envios locais ficam separados em cada instalação.

1. Em **Ordens**, escolha o serviço e toque em **Iniciar com GPS**.
2. Permita a localização precisa durante o uso e as notificações. Aguarde o primeiro ponto no mapa e a notificação de GPS ativo antes de abrir o Waze.
3. Para voltar, toque na notificação. A confirmação exige uma nova leitura do celular. Concluir, liberar ou cancelar encerra o compartilhamento. Se não puder fazer o serviço, libere a ordem para a equipe.
4. Se o Android interromper o processo ou o GPS, reabra a ordem e toque em **Ativar GPS**. O painel distingue o último sinal da posição atual.

A administração pode acompanhar pelo [mapa no navegador](https://jonasrs1992.github.io/Tele-entulho/). No navegador do motorista a atualização depende de manter a página visível.

## Funcionamento

O aplicativo contém a interface web do mesmo commit. Atualizações do APK devem ser instaladas no aparelho. A interface carrega apenas arquivos incorporados e se comunica com o serviço da equipe por HTTPS. O Android abre Waze, telefone e WhatsApp em aplicativos externos.

O serviço de localização começa com a tela visível e o aceite do motorista. Usa uma notificação contínua, sem pedir permissão permanente de localização. O envio de pontos usa uma chave temporária específica da ordem. O serviço não recebe a senha nem o token da conta. A posição é enviada a cada cinco segundos se houver novas leituras válidas. Uma breve interrupção de comunicação pode deixar lacunas. O mapa identifica sinais com 45 segundos ou mais como antigos.

A precisão aceita é de até 120 metros. O início de uma OS exige internet. Se a conexão cair depois, a confirmação pode ficar na fila criptografada do aparelho com a posição e a hora, até sincronizar. Uma foto opcional tem seu próprio registro. O trajeto ao vivo é removido ao concluir, liberar ou cancelar a ordem. Uma desconexão inesperada pode deixar o último sinal visível por até uma hora.

O Android encerra o envio ao remover o app das tarefas recentes, interromper o aplicativo ou revogar a localização. O serviço também termina se a ordem perder validade, depois de cinco minutos sem contato com o servidor ou após oito horas. Para continuar um atendimento interrompido, abra a ordem e reative o GPS.

## Gerar uma nova versão

Use Linux, Android SDK Platform 35, Build Tools 35.0.0, Python 3 e JDK 17 ou 21. Defina ANDROID_HOME, KEYSTORE e PASS_FILE com caminhos absolutos. A chave usa o alias tele. Guarde a chave e a senha em local privado, fora da pasta do projeto e do GitHub. Para usar o compilador Eclipse, defina ECJ com o caminho do JAR. O compilador padrão é javac.

Ao alterar a interface, atualize o cache em sw.js. Aumente versionCode e versionName no manifesto antes de distribuir outra versão.

Execute `bash android/build.sh` na raiz do repositório. O script assina o APK e verifica a assinatura e o alinhamento. Sem KEYSTORE ele gera apenas um APK temporário sem assinatura. Confira se o certificado SHA-256 continua sendo `ca7f04ca4c784cdc9a8b14c65cbb21be03463c4d03ed3a3a8a47627d23b12142`.
