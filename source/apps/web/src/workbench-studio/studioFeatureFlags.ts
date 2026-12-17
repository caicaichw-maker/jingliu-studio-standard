/**
 * 镜流 Studio 发布与开发态编译开关：
 * - 当构建时注入 VITE_DELIVERY_MODE=1，Vite/Rollup 会在打包阶段静态裁剪所有开发版专属模块（含云端技能工坊 UI），
 *   确保交付版前端包内零技能工坊代码、零旧画布入口。
 */
export const IS_DELIVERY_BUILD = import.meta.env.VITE_DELIVERY_MODE === '1'
export const DEFAULT_ENTRY_IS_WORKBENCH =
  IS_DELIVERY_BUILD || import.meta.env.VITE_DEFAULT_ENTRY === 'workbench'
