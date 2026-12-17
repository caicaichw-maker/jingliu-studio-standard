/** Original workbench submission contract: one control header and Chinese timeline blocks. */
export const REPLICA_GLOBAL_CONTROL='【Seedance全局控制】纯净画面，无字幕、花字、水印、标识及任何可读文字；全部台词只生成声音；参考图中的原有文字不继承、不重绘。';
export function validateReplicaPromptFormat(prompt:string):void{
 if(!/^0\s*秒\s*[-—]\s*\d+(?:\.\d+)?\s*秒\s*[：:]/.test(prompt.trim()))throw new Error('复刻提示词必须从“0秒 - N秒：阶段标题”开始');
 if(/^\s*#{1,6}\s/m.test(prompt)||prompt.includes('**'))throw new Error('复刻提示词不能包含Markdown标题或加粗标记');
 for(const field of ['场景','构图','主体','微表情','动作','背景动态','镜头','Seedance提示词'])if(!prompt.includes('* '+field+'：'))throw new Error('复刻提示词缺少原工作台字段：'+field);
}
