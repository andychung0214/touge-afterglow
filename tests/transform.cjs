module.exports = {
  process(source) {
    return require('esbuild').transformSync(source, { loader: 'ts', format: 'cjs', target: 'node22' });
  },
};
