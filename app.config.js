// Keep normal local and native configuration unchanged. The portfolio export
// is explicitly hosted at its existing subpath.
module.exports = ({config}) => {
 const base=process.env.EMOREMIND_WEB_BASE;
 return base ? {...config,experiments:{...config.experiments,baseUrl:base}} : config;
};
