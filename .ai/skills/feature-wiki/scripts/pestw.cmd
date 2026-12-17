<?php /*
@echo off
setlocal EnableDelayedExpansion
set "PESTW_RELAY_STAGE="
set "PESTW_COMMANDLINE=!cmdcmdline!"
set "PESTW_AFTER=!PESTW_COMMANDLINE:* /V:ON /E:ON /D /C (=!"
if "!PESTW_COMMANDLINE!"=="!PESTW_AFTER!" goto pestw_direto
setlocal DisableDelayedExpansion
set "PESTW_RELAY_STAGE=1"
php "%~f0"
exit /b %errorlevel%
:pestw_direto
setlocal DisableDelayedExpansion
php "%~f0" %*
exit /b %errorlevel%

pestw.cmd - lançador poliglota (batch + PHP) do Pest no Windows. Arquivo CRLF.

Por que existe: o pest --mutate relança argv[0] (vendor/bin/pest, proxy sem extensão: script sh ou
PHP, conforme a versão do Composer) por Symfony Process; o cmd não executa arquivo sem extensão, o
subprocesso sai com código 1 em ~30 ms e o plugin conta qualquer saída não-zero como mutante morto:
100 % falso (feature-wiki, references/pest-5.md). Com este lançador, argv[0] é o próprio .cmd (%~f0,
path completo), que o cmd executa. O score só vale com Duration compatível com N x tempo dos testes
cobridores e com a lista de sobreviventes.

Dois caminhos (issue #1 da coletânea):
- Chamado pelo Symfony Process (o relançamento de cada mutante): o Symfony embrulha o comando em
  `cmd /V:ON /E:ON /D /C (...)` e guarda os argumentos com aspas em variáveis !sf_proc_...!. Repassar
  com %* faria o cmd interpretar a linha de novo: o filtro que o plugin monta com 2+ testes
  cobridores, --filter="A::(.*)x|A::(.*)y", tem aspas literais, e o | sai das aspas e vira pipe. O
  subprocesso saía com 255 em ~0,2 s e o mutante contava como morto (medido: 98,58 % pelo lançador
  contra 57,09 % real; numa fixture com 2 testes fracos, 100 % contra 0 %). Por isso, nesse caminho o
  batch não repassa nada: o PHP lê a linha original em CMDCMDLINE, expande uma vez as variáveis do
  Symfony e relança `php este-arquivo argumentos` por CreateProcess (bypass_shell), sem o cmd.
- Chamado direto (Git Bash, PowerShell, cmd): repassa %* como antes, com delayed expansion desligada.
O PHP vê a 1ª linha como abertura de tag + comentário e só executa o código abaixo; o cmd lê a 1ª
linha como comando inválido (ecoa a linha, reclama e segue). O Pest é procurado pelo diretório
corrente (getcwd()): rodar na raiz do projeto. Nada de path fixo; o arquivo fica em {skills}.

Uso (na raiz do projeto Laravel):
  Git Bash:    XDEBUG_MODE=coverage cmd //c "$(cygpath -w {skills}/feature-wiki/scripts/pestw.cmd)" tests/Feature/{Feature} --mutate --path=app/Models/X.php --covered-only --parallel
  PowerShell:  $env:XDEBUG_MODE='coverage'; & "{skills}\feature-wiki\scripts\pestw.cmd" tests/Feature/{Feature} --mutate --path=app/Models/X.php --covered-only --parallel
  cmd:         set XDEBUG_MODE=coverage& "{skills}\feature-wiki\scripts\pestw.cmd" tests/Feature/{Feature} --mutate --path=app/Models/X.php --covered-only --parallel
  (--path= é o filtro verificado; --class= é o fallback se a versão instalada do Pest não aceitar --path.)
  (No Git Bash, o cygpath -w é obrigatório: o cmd lê a / como início de opção — ".ai/skills/..." falha
  com "'.ai' não é reconhecido como um comando interno" — e o nome solto (pestw.cmd) não é procurado
  na pasta corrente com NoDefaultCurrentDirectoryInExePath definida, como no Bash do Claude Code.)

Quem chama: feature-wiki step 10 / Verificação Final (pest --mutate); feature-quality-gate,
dimensão K2; feature-test-design, fechamento do ciclo de mutação.
Contrato: repassa os argumentos byte a byte (inclusive | & ^ % ! aspas e espaços) e devolve o código de
saída do Pest. Fora da raiz do projeto (sem vendor/pestphp/pest/bin/pest no diretório corrente), o
require falha e sai com 255. Conferido com Symfony Process 8.1 e pest-plugin-mutate 5.0.2. O embrulho
é reconhecido pelo texto " /V:ON /E:ON /D /C (": se outra versão do Symfony mudá-lo, cai no caminho
direto (a falha antiga); se o texto bater e o resto não, sai com 1 e mensagem no stderr. Nos dois casos
o plugin conta o mutante como morto: score alto com Duration curta continua sendo o sinal a conferir.

Exemplo de falha (saída real, 2026-12-17; diretório sem vendor/, paths encurtados com ...):
  $ cmd //c "$(cygpath -w .ai/skills/feature-wiki/scripts/pestw.cmd)" --version
  C:\...\sem-vendor>/*0<?php
  A sintaxe do nome do arquivo, do nome do diretório ou do rótulo do volume está incorreta.
  PHP Warning:  require(C:\...\sem-vendor/vendor/pestphp/pest/bin/pest): Failed to open stream: No such file or directory in C:\...\pestw.cmd on line 90
  PHP Fatal error:  Uncaught Error: Failed opening required 'C:\...\sem-vendor/vendor/pestphp/pest/bin/pest' (include_path='.;C:\php\pear') in C:\...\pestw.cmd:90
  (exit 255. A 2ª e a 3ª linhas são o cmd ecoando e rejeitando a 1ª linha do arquivo: aparecem em
  toda execução e não afetam o código de saída. O PHP repete o Warning e o Fatal error no stdout.)
*/
if (getenv('PESTW_RELAY_STAGE') === '1') {
    putenv('PESTW_RELAY_STAGE');
    // Linha original do embrulho do Symfony: cmd /V:ON /E:ON /D /C ("este.cmd" args) [1>"out" 2>"err"]
    $linha = getenv('PESTW_COMMANDLINE');
    if (!is_string($linha) || !preg_match('~ /V:ON /E:ON /D /C \((.*)\)(?: [12]>"[^"]*")*$~sD', $linha, $m)) {
        fwrite(STDERR, "pestw.cmd: linha de comando do Symfony Process em formato desconhecido; nada foi executado.\n");
        exit(1);
    }
    // Tira só o primeiro token (o próprio .cmd); o resto mantém a codificação de argumentos do Windows.
    $resto = preg_replace('~^(?:"[^"]*"|[^\s]+)\s*~', '', $m[1], 1);
    // Expande uma vez as variáveis do Symfony, como ele pretendia; os dados nunca voltam ao cmd.
    $resto = preg_replace_callback('~!([^!]+)!~', static function ($v) {
        $valor = getenv($v[1]);
        if ($valor === false) {
            fwrite(STDERR, "pestw.cmd: variável de argumento ausente: {$v[1]}\n");
            exit(1);
        }
        return $valor;
    }, $resto);
    $comando = '"' . PHP_BINARY . '" "' . __FILE__ . '" ' . $resto;
    $processo = proc_open($comando, [STDIN, STDOUT, STDERR], $pipes, null, null, ['bypass_shell' => true]);
    exit(is_resource($processo) ? proc_close($processo) : 1);
}
require getcwd() . '/vendor/pestphp/pest/bin/pest';
