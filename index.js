const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  Routes,
  REST,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionsBitField,
  ChannelType
} = require('discord.js');
const fs = require('fs');

/* === 환경변수 === */
const TOKEN = process.env.TOKEN; // MTQ2... 새 토큰으로 변경 권장
const CLIENT_ID = process.env.CLIENT_ID; // 1462240497618784429
const GUILD_ID = process.env.GUILD_ID; // 자기 서버 ID
const THANKS_CHANNEL_ID = process.env.THANKS_CHANNEL_ID; // 1460452063921049772

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

/* === 데이터 저장 === */
let accounts = fs.existsSync('./accounts.json') ? JSON.parse(fs.readFileSync('./accounts.json')) : {};
let ticketData = fs.existsSync('./ticket.json') ? JSON.parse(fs.readFileSync('./ticket.json')) : { adminRoleId: null, ticketCategory: null, ticketChannel: null };

function saveAccounts() { fs.writeFileSync('./accounts.json', JSON.stringify(accounts, null, 2)); }
function saveTicket() { fs.writeFileSync('./ticket.json', JSON.stringify(ticketData, null, 2)); }

/* === 슬래시 명령 === */
const commands = [
  new SlashCommandBuilder()
    .setName('계좌등록')
    .setDescription('관리자 전용 계좌 등록')
    .addStringOption(o => o.setName('이름').setDescription('계좌 이름').setRequired(true))
    .addStringOption(o => o.setName('은행').setDescription('은행명').setRequired(true))
    .addStringOption(o => o.setName('계좌').setDescription('계좌번호').setRequired(true)),

  new SlashCommandBuilder()
    .setName('계좌')
    .setDescription('계좌 송금')
    .addStringOption(o => o.setName('이름').setDescription('계좌 이름').setRequired(true))
    .addStringOption(o => o.setName('금액').setDescription('송금 금액').setRequired(true)),

  new SlashCommandBuilder()
    .setName('티켓설정')
    .setDescription('티켓 시스템 설정')
    .addChannelOption(o => o.setName('채널').setDescription('티켓 버튼 채널').setRequired(true))
    .addChannelOption(o => o.setName('카테고리').setDescription('티켓 채널 생성 카테고리').setRequired(true))
    .addRoleOption(o => o.setName('관리자역할').setDescription('티켓 관리자 역할').setRequired(true)),

  new SlashCommandBuilder()
    .setName('입장로그설정')
    .setDescription('입장/퇴장 로그 채널 설정')
    .addChannelOption(o => o.setName('채널').setDescription('로그 채널').setRequired(true))
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);
(async () => {
  try { await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands }); console.log('✅ 슬래시 명령어 등록 완료'); }
  catch(e) { console.error(e); }
})();

/* === 준비 완료 === */
client.once('ready', () => console.log(`✅ 로그인됨: ${client.user.tag}`));

/* ================= 인터랙션 처리 ================= */
client.on('interactionCreate', async interaction => {
  if(interaction.isChatInputCommand()) {

    // 계좌 등록
    if(interaction.commandName === '계좌등록') {
      if(!interaction.memberPermissions.has(PermissionsBitField.Flags.Administrator)) return interaction.reply({ content:'❌ 관리자만 가능', ephemeral:true });
      const name = interaction.options.getString('이름');
      const bank = interaction.options.getString('은행');
      const number = interaction.options.getString('계좌');
      accounts[name] = { bank, number };
      saveAccounts();
      return interaction.reply(`✅ ${name} 계좌 등록 완료`);
    }

    // 계좌 송금
    if(interaction.commandName === '계좌') {
      const name = interaction.options.getString('이름');
      const amount = interaction.options.getString('금액');
      if(!accounts[name]) return interaction.reply({ content:'❌ 해당 계좌 없음', ephemeral:true });
      const acc = accounts[name];
      const embed = new EmbedBuilder()
        .setTitle('💳 송금 정보')
        .addFields(
          { name:'이름', value:name, inline:true },
          { name:'금액', value:amount, inline:true },
          { name:'은행', value:acc.bank, inline:true },
          { name:'계좌번호', value:acc.number }
        ).setColor(0xff0000);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`sent_${interaction.user.id}_${name}_${amount}`).setLabel('💸 송금 완료').setStyle(ButtonStyle.Success)
      );
      return interaction.reply({ embeds:[embed], components:[row] });
    }

    // 티켓 설정
    if(interaction.commandName === '티켓설정') {
      const ch = interaction.options.getChannel('채널');
      const cat = interaction.options.getChannel('카테고리');
      const role = interaction.options.getRole('관리자역할');
      ticketData.ticketChannel = ch.id;
      ticketData.ticketCategory = cat.id;
      ticketData.adminRoleId = role.id;
      saveTicket();

      const embed = new EmbedBuilder().setTitle('🎫 티켓').setDescription('버튼 눌러 티켓 생성').setColor(0xff0000);
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('create_ticket').setLabel('🎫 티켓 생성').setStyle(ButtonStyle.Primary));
      await ch.send({ embeds:[embed], components:[row] });
      return interaction.reply({ content:'✅ 티켓 시스템 설정 완료', ephemeral:true });
    }

    // 입장 로그 설정
    if(interaction.commandName === '입장로그설정') {
      const ch = interaction.options.getChannel('채널');
      ticketData.logChannel = ch.id;
      saveTicket();
      return interaction.reply({ content:'✅ 로그 채널 설정 완료', ephemeral:true });
    }
  }

  // 버튼 처리
  if(interaction.isButton()) {
    if(interaction.customId.startsWith('sent_')) {
      const [, userId, name, amount] = interaction.customId.split('_');
      if(interaction.user.id !== userId) return interaction.reply({ content:'❌ 송금한 사람만', ephemeral:true });
      const embed = new EmbedBuilder().setTitle('✅ 송금 완료').setDescription(`<@${userId}>님이 ${amount} 송금 완료`).setColor(0x00ff00);
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`confirm_${userId}_${name}_${amount}`).setLabel('✔ 확인 완료').setStyle(ButtonStyle.Primary));
      return interaction.update({ embeds:[embed], components:[row] });
    }

    if(interaction.customId.startsWith('confirm_')) {
      if(!interaction.member.roles.cache.has(ticketData.adminRoleId)) return interaction.reply({ content:'❌ 관리자만 확인 가능', ephemeral:true });
      const [, userId, , amount] = interaction.customId.split('_');
      const channel = await client.channels.fetch(THANKS_CHANNEL_ID);
      channel.send(`🎉 <@${userId}>님 ${amount} 구매 감사합니다!`);
      return interaction.update({ content:'✅ 거래 확인 완료', embeds:[], components:[] });
    }

    // 티켓 생성
    if(interaction.customId === 'create_ticket') {
      const ch = await interaction.guild.channels.create({
        name:`ticket-${interaction.user.username}`,
        type: ChannelType.GuildText,
        parent: ticketData.ticketCategory,
        permissionOverwrites:[
          { id: interaction.guild.roles.everyone.id, deny:[PermissionsBitField.Flags.ViewChannel] },
          { id: interaction.user.id, allow:[PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] },
          { id: ticketData.adminRoleId, allow:[PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }
        ]
      });

      const embed = new EmbedBuilder().setTitle('🎫 티켓 생성됨').setDescription('관리자가 도와드립니다.\n완료되면 닫기 버튼').setColor(0x00ff00);
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('close_ticket').setLabel('🔒 닫기').setStyle(ButtonStyle.Danger));
      ch.send({ content:`<@${interaction.user.id}>`, embeds:[embed], components:[row] });
      return interaction.reply({ content:`✅ 티켓 생성됨: ${ch}`, ephemeral:true });
    }

    if(interaction.customId === 'close_ticket') {
      if(!interaction.member.roles.cache.has(ticketData.adminRoleId)) return interaction.reply({ content:'❌ 관리자만', ephemeral:true });
      return interaction.channel.delete();
    }
  }
});

/* 입장 로그 */
client.on('guildMemberAdd', m => {
  if(!ticketData.logChannel) return;
  const ch = m.guild.channels.cache.get(ticketData.logChannel);
  if(!ch) return;
  ch.send({ embeds:[ new EmbedBuilder().setTitle('📥 입장').setDescription(`<@${m.id}> 님 입장`).setColor(0x00ff00).setTimestamp() ] });
});

/* 퇴장 로그 */
client.on('guildMemberRemove', m => {
  if(!ticketData.logChannel) return;
  const ch = m.guild.channels.cache.get(ticketData.logChannel);
  if(!ch) return;
  ch.send({ embeds:[ new EmbedBuilder().setTitle('📤 퇴장').setDescription(`${m.user.tag} 님 퇴장`).setColor(0xff0000).setTimestamp() ] });
});

client.login(TOKEN);

