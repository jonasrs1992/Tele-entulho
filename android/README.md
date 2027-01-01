# Tele Entulho para Android

O motorista instala o [APK da equipe](https://jonasrs1992.github.io/Tele-entulho/Tele-Entulho-Android.apk) e entra com o mesmo usuário do painel. Sincronize os envios pendentes no navegador antes de mudar de aplicativo. O login e os envios locais ficam separados em cada instalação.

1. Em **Ordens**, escolha o serviço e toque em **Iniciar com GPS**.
2. Permita a localização precisa durante o uso e as notificações. Aguarde o primeiro ponto no mapa e a notificação de GPS ativo antes de abrir o Waze.
3. Para voltar, toque na notificação. A confirmação exige uma nova leitura do celular. Concluir, liberar ou cancelar encerra o compartilhamento. Se não puder fazer o serviço, libere a ordem para a equipe.
4. Se o Android interromper o processo ou o GPS, reabra a ordem e toque em **Ativar GPS**. O painel distingue o último sinal da posição atual.

A administração pode acompanhar pelo [mapa no navegador](https://jonasrs1992.github.io/Tele-entulho/). No navegador do motorista a atualização depende de manter a página visível.

## Navegar dentro do Tele Entulho 9.0

1. Com o veículo parado, toque em **Navegar até o destino** no mapa ou em **Navegar** na ordem que você iniciou.
2. Confira o local da bandeira, o caminho e as restrições de circulação. Se o ponto estiver errado, toque em **Ajustar**, mova o mapa e toque em **Usar este ponto**. A correção vale para a navegação atual. Se houver apenas um bairro, marque um ponto antes de partir.
3. Toque em **Iniciar navegação** ou **Confirmar ponto e navegar**. O mapa indica o trecho à frente em azul. O trecho percorrido fica cinza. A previsão usa as ruas locais de Sapiranga, sem trânsito ao vivo. A rota não garante passagem para caminhões. Respeite o limite de altura, peso, largura e a sinalização local.
4. Com o guia aberto, o app mantém a tela ativa. O alto-falante controla as instruções em português. Toque numa instrução para ouvi-la novamente, com o veículo parado. Se faltar a voz, verifique o volume de mídia e se o Android tem uma voz local em português do Brasil instalada. O alvo volta a seguir sua posição depois de mover o mapa.
5. O guia aguarda o retorno do GPS se a posição tiver mais de 15 segundos ou imprecisão maior que 40 m. Ao sair do caminho, usa duas leituras para confirmar o desvio. Se houver perda de conexão, o mapa do APK continua no aparelho, mas o painel da equipe pode ficar desatualizado.
6. No destino, estacione em segurança e toque em **Registrar entrega**, **Confirmar troca** ou **Confirmar retirada**. A chegada não encerra a ordem sozinha. Fechar o guia pelo **X** mantém o GPS da ordem. Ao usar outro aplicativo, a voz fica em pausa e o serviço de localização continua ativo conforme as condições abaixo.

Veja também [dados, limites de cobertura e licença do mapa](../navegacao/DADOS.md).

## Funcionamento

O aplicativo contém a interface web do mesmo commit. Atualizações do APK devem ser instaladas no aparelho. A interface carrega apenas arquivos incorporados e se comunica com o serviço da equipe por HTTPS. O Android abre Waze, telefone e WhatsApp em aplicativos externos.

O serviço de localização começa com a tela visível e o aceite do motorista. Usa uma notificação contínua, sem pedir permissão permanente de localização. O envio de pontos usa uma chave temporária específica da ordem. O serviço não recebe a senha nem o token da conta. A posição é enviada a cada cinco segundos se houver novas leituras válidas. Uma breve interrupção de comunicação pode deixar lacunas. O mapa identifica sinais com 45 segundos ou mais como antigos.

A precisão aceita é de até 120 metros. O início de uma OS exige internet. Se a conexão cair depois, a confirmação pode ficar na fila criptografada do aparelho com a posição e a hora, até sincronizar. Uma foto opcional tem seu próprio registro. O trajeto ao vivo é removido ao concluir, liberar ou cancelar a ordem. Uma desconexão inesperada pode deixar o último sinal visível por até uma hora.

O Android encerra o envio ao remover o app das tarefas recentes, interromper o aplicativo ou revogar a localização. O serviço também termina se a ordem perder validade, depois de cinco minutos sem contato com o servidor ou após oito horas. Para continuar um atendimento interrompido, abra a ordem e reative o GPS.

## Gerar uma nova versão

Use Linux, Android SDK Platform 35, Build Tools 35.0.0, Python 3 e JDK 17 ou 21. Defina ANDROID_HOME, KEYSTORE e PASS_FILE com caminhos absolutos. A chave usa o alias tele. Guarde a chave e a senha em local privado, fora da pasta do projeto e do GitHub. Para usar o compilador Eclipse, defina ECJ com o caminho do JAR. O compilador padrão é javac.

Ao alterar a interface, atualize o cache em sw.js. Aumente versionCode e versionName no manifesto antes de distribuir outra versão.

Execute `bash android/build.sh` na raiz do repositório. O script assina o APK e verifica a assinatura e o alinhamento. Sem KEYSTORE ele gera apenas um APK temporário sem assinatura. Confira se o certificado SHA-256 continua sendo `ca7f04ca4c784cdc9a8b14c65cbb21be03463c4d03ed3a3a8a47627d23b12142`.
