import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      // Conta TODOS os arquivos de src/, mesmo os que nenhum teste carrega.
      // (Sem isto, arquivo nunca testado simplesmente "some" do relatório e o percentual fica inflado.)
      include: ['src/**/*.js'],
      // server.js só monta as peças e liga o servidor; é verificado rodando o sistema de verdade.
      exclude: ['src/server.js'],
      reporter: ['text', 'html'],
    },
  },
});
